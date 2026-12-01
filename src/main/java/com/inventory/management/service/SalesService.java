
package com.inventory.management.service;

import com.inventory.management.dto.request.SalesItemRequest;
import com.inventory.management.dto.request.SalesRequest;
import com.inventory.management.dto.response.SalesItemResponse;
import com.inventory.management.dto.response.SalesResponse;
import com.inventory.management.entity.Customer;
import com.inventory.management.entity.Product;
import com.inventory.management.entity.Sales;
import com.inventory.management.entity.SalesItem;
import com.inventory.management.enums.SalesStatus;
import com.inventory.management.enums.StockMovementType;
import com.inventory.management.exception.CustomerNotFoundException;
import com.inventory.management.exception.InvalidSalesOperationException;
import com.inventory.management.exception.ProductNotFoundException;
import com.inventory.management.exception.SalesNotFoundException;
import com.inventory.management.repository.CustomerRepository;
import com.inventory.management.repository.ProductRepository;
import com.inventory.management.repository.SalesRepository;
import com.inventory.management.util.BusinessCodeGenerator;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

@Service
@Transactional
public class SalesService {

    private final SalesRepository salesRepository;
    private final ProductRepository productRepository;
    private final CustomerRepository customerRepository;
    private final InventoryService inventoryService;
    private final SalesInvoiceService salesInvoiceService;
    private final BusinessCodeGenerator businessCodeGenerator;

    public SalesService(
            SalesRepository salesRepository,
            ProductRepository productRepository,
            CustomerRepository customerRepository,
            InventoryService inventoryService,
            SalesInvoiceService salesInvoiceService,
            BusinessCodeGenerator businessCodeGenerator
    ) {
        this.salesRepository = salesRepository;
        this.productRepository = productRepository;
        this.customerRepository = customerRepository;
        this.inventoryService = inventoryService;
        this.salesInvoiceService = salesInvoiceService;
        this.businessCodeGenerator = businessCodeGenerator;
    }

    public SalesResponse createSales(SalesRequest request) {

        validateRequest(request);

        Customer customer = customerRepository.findById(request.getCustomerId())
                .orElseThrow(() -> new CustomerNotFoundException(
                        "Customer not found with ID: " + request.getCustomerId()
                ));

        if (!Boolean.TRUE.equals(customer.getActive())) {
            throw new InvalidSalesOperationException(
                    "Cannot create sales for an inactive customer"
            );
        }

        Map<Long, Integer> requestedQuantities =
                aggregateQuantities(request.getItems());

        Map<Long, Product> lockedProducts =
                lockAndValidateProducts(requestedQuantities);

        Sales sales = new Sales();

        sales.setSalesNumber(
                businessCodeGenerator.nextCode("SALES", "SO")
        );
        sales.setCustomer(customer);
        sales.setStatus(SalesStatus.DRAFT);

        BigDecimal totalAmount = BigDecimal.ZERO;

        for (SalesItemRequest itemRequest : request.getItems()) {

            Product product = lockedProducts.get(itemRequest.getProductId());

            SalesItem item = createSalesItem(
                    sales,
                    product,
                    itemRequest.getQuantity()
            );

            sales.getItems().add(item);
            totalAmount = totalAmount.add(item.getSubtotal());
        }

        sales.setTotalAmount(totalAmount);

        Sales savedSales = salesRepository.save(sales);

        return convertToResponse(savedSales);
    }

    @Transactional(readOnly = true)
    public List<SalesResponse> getAllSales() {
        return salesRepository.findAllWithDetails()
                .stream()
                .map(this::convertToResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public SalesResponse getSalesById(Long id) {
        return convertToResponse(findSalesById(id));
    }

    public SalesResponse completeSales(Long id) {

        Sales sales = findSalesByIdForUpdate(id);

        if (sales.getStatus() != SalesStatus.DRAFT) {
            throw new InvalidSalesOperationException(
                    "Only DRAFT sales can be completed"
            );
        }

        if (sales.getItems() == null || sales.getItems().isEmpty()) {
            throw new InvalidSalesOperationException(
                    "Cannot complete sales without items"
            );
        }

        Map<Long, Integer> requestedQuantities = new TreeMap<>();

        for (SalesItem item : sales.getItems()) {

            if (item.getQuantity() == null || item.getQuantity() <= 0) {
                throw new InvalidSalesOperationException(
                        "Sales item quantity must be greater than zero"
                );
            }

            requestedQuantities.merge(
                    item.getProduct().getId(),
                    item.getQuantity(),
                    Math::addExact
            );
        }

        Map<Long, Product> lockedProducts =
                lockAndValidateProducts(requestedQuantities);

        for (Map.Entry<Long, Integer> entry : requestedQuantities.entrySet()) {

            Product product = lockedProducts.get(entry.getKey());

            int available = safeQuantity(product.getQuantity());
            int required = entry.getValue();

            if (available < required) {
                throw insufficientStock(product, available, required);
            }
        }

        for (Map.Entry<Long, Integer> entry : requestedQuantities.entrySet()) {

            Product product = lockedProducts.get(entry.getKey());

            inventoryService.decreaseStock(
                    product,
                    entry.getValue(),
                    StockMovementType.SALE,
                    sales.getSalesNumber(),
                    "Sales completed"
            );
        }

        sales.setStatus(SalesStatus.COMPLETED);

        Sales savedSales = salesRepository.save(sales);

        salesInvoiceService.createInvoiceFromSales(savedSales.getId());

        return convertToResponse(savedSales);
    }

    public SalesResponse cancelSales(Long id) {

        Sales sales = findSalesByIdForUpdate(id);

        if (sales.getStatus() != SalesStatus.DRAFT) {
            throw new InvalidSalesOperationException(
                    "Only DRAFT sales can be cancelled"
            );
        }

        sales.setStatus(SalesStatus.CANCELLED);

        return convertToResponse(salesRepository.save(sales));
    }

    public SalesResponse updateSales(Long id, SalesRequest request) {

        validateRequest(request);

        Sales sales = findSalesByIdForUpdate(id);

        if (sales.getStatus() != SalesStatus.DRAFT) {
            throw new InvalidSalesOperationException(
                    "Only DRAFT sales can be updated"
            );
        }

        Customer customer = customerRepository.findById(request.getCustomerId())
                .orElseThrow(() -> new CustomerNotFoundException(
                        "Customer not found with ID: " + request.getCustomerId()
                ));

        if (!Boolean.TRUE.equals(customer.getActive())) {
            throw new InvalidSalesOperationException(
                    "Cannot update sales with an inactive customer"
            );
        }

        Map<Long, Integer> requestedQuantities =
                aggregateQuantities(request.getItems());

        Map<Long, Product> lockedProducts =
                lockAndValidateProducts(requestedQuantities);

        BigDecimal totalAmount = BigDecimal.ZERO;
        List<SalesItem> newItems = new ArrayList<>();

        for (SalesItemRequest itemRequest : request.getItems()) {

            Product product = lockedProducts.get(itemRequest.getProductId());

            SalesItem item = createSalesItem(
                    sales,
                    product,
                    itemRequest.getQuantity()
            );

            newItems.add(item);
            totalAmount = totalAmount.add(item.getSubtotal());
        }

        sales.setCustomer(customer);
        sales.getItems().clear();
        sales.getItems().addAll(newItems);
        sales.setTotalAmount(totalAmount);

        return convertToResponse(salesRepository.save(sales));
    }

    private void validateRequest(SalesRequest request) {

        if (request == null) {
            throw new InvalidSalesOperationException(
                    "Sales request is required"
            );
        }

        if (request.getCustomerId() == null) {
            throw new InvalidSalesOperationException(
                    "Customer ID is required"
            );
        }

        if (request.getItems() == null || request.getItems().isEmpty()) {
            throw new InvalidSalesOperationException(
                    "Sales must contain at least one item"
            );
        }

        for (SalesItemRequest item : request.getItems()) {

            if (item == null || item.getProductId() == null) {
                throw new InvalidSalesOperationException(
                        "Product ID is required"
                );
            }

            if (item.getQuantity() == null || item.getQuantity() <= 0) {
                throw new InvalidSalesOperationException(
                        "Product quantity must be greater than zero"
                );
            }
        }
    }

    private Map<Long, Integer> aggregateQuantities(
            List<SalesItemRequest> items
    ) {
        Map<Long, Integer> quantities = new TreeMap<>();

        try {
            for (SalesItemRequest item : items) {
                quantities.merge(
                        item.getProductId(),
                        item.getQuantity(),
                        Math::addExact
                );
            }
        } catch (ArithmeticException exception) {
            throw new InvalidSalesOperationException(
                    "Requested product quantity is too large"
            );
        }

        return quantities;
    }

    private Map<Long, Product> lockAndValidateProducts(
            Map<Long, Integer> requestedQuantities
    ) {
        Map<Long, Product> lockedProducts = new LinkedHashMap<>();

        for (Map.Entry<Long, Integer> entry : requestedQuantities.entrySet()) {

            Long productId = entry.getKey();

            Product product = productRepository.findByIdForUpdate(productId)
                    .orElseThrow(() -> new ProductNotFoundException(
                            "Product not found with ID: " + productId
                    ));

            if (!Boolean.TRUE.equals(product.getActive())) {
                throw new InvalidSalesOperationException(
                        "Cannot sell an inactive product: "
                                + product.getProductName()
                );
            }

            int available = safeQuantity(product.getQuantity());
            int required = entry.getValue();

            if (available <= 0) {
                throw new InvalidSalesOperationException(
                        "Product is out of stock: "
                                + product.getProductName()
                );
            }

            if (required > available) {
                throw insufficientStock(product, available, required);
            }

            lockedProducts.put(productId, product);
        }

        return lockedProducts;
    }

    private SalesItem createSalesItem(
            Sales sales,
            Product product,
            int quantity
    ) {
        BigDecimal unitPrice = product.getSellingPrice();

        if (unitPrice == null || unitPrice.compareTo(BigDecimal.ZERO) < 0) {
            throw new InvalidSalesOperationException(
                    "Invalid selling price for product: "
                            + product.getProductName()
            );
        }

        SalesItem item = new SalesItem();

        item.setSales(sales);
        item.setProduct(product);
        item.setProductCodeSnapshot(product.getProductCode());
        item.setProductNameSnapshot(product.getProductName());
        item.setQuantity(quantity);
        item.setUnitPrice(unitPrice);
        item.setSubtotal(
                unitPrice.multiply(BigDecimal.valueOf(quantity))
        );

        return item;
    }

    private int safeQuantity(Integer quantity) {
        return quantity == null ? 0 : quantity;
    }

    private InvalidSalesOperationException insufficientStock(
            Product product,
            int available,
            int required
    ) {
        return new InvalidSalesOperationException(
                "Insufficient stock for product: "
                        + product.getProductName()
                        + ". Available: "
                        + available
                        + ", Required: "
                        + required
        );
    }

    private Sales findSalesById(Long id) {
        return salesRepository.findById(id)
                .orElseThrow(() -> new SalesNotFoundException(
                        "Sales not found with ID: " + id
                ));
    }

    private Sales findSalesByIdForUpdate(Long id) {
        return salesRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new SalesNotFoundException(
                        "Sales not found with ID: " + id
                ));
    }

    private SalesResponse convertToResponse(Sales sales) {

        SalesResponse response = new SalesResponse();

        response.setId(sales.getId());
        response.setSalesNumber(sales.getSalesNumber());
        response.setCustomerId(sales.getCustomer().getId());
        response.setCustomerName(sales.getCustomer().getCustomerName());
        response.setSalesDate(sales.getSalesDate());
        response.setTotalAmount(sales.getTotalAmount());
        response.setStatus(sales.getStatus());

        List<SalesItemResponse> items = sales.getItems()
                .stream()
                .map(item -> {

                    SalesItemResponse itemResponse =
                            new SalesItemResponse();

                    itemResponse.setId(item.getId());
                    itemResponse.setProductId(item.getProduct().getId());

                    itemResponse.setProductCode(
                            item.getProductCodeSnapshot() != null
                                    ? item.getProductCodeSnapshot()
                                    : item.getProduct().getProductCode()
                    );

                    itemResponse.setProductName(
                            item.getProductNameSnapshot() != null
                                    ? item.getProductNameSnapshot()
                                    : item.getProduct().getProductName()
                    );

                    itemResponse.setQuantity(item.getQuantity());
                    itemResponse.setUnitPrice(item.getUnitPrice());
                    itemResponse.setSubtotal(item.getSubtotal());

                    return itemResponse;
                })
                .toList();

        response.setItems(items);

        return response;
    }
}
