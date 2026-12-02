package com.inventory.management.service;

import com.inventory.management.dto.response.PurchaseInvoiceItemResponse;
import com.inventory.management.dto.response.PurchaseInvoiceResponse;

import com.inventory.management.entity.Purchase;
import com.inventory.management.entity.PurchaseInvoice;
import com.inventory.management.entity.PurchaseInvoiceItem;
import com.inventory.management.entity.PurchaseItem;
import com.inventory.management.entity.Supplier;

import com.inventory.management.enums.PurchaseInvoiceStatus;
import com.inventory.management.enums.PurchaseStatus;
import com.inventory.management.enums.SupplierCreditTransactionType;

import com.inventory.management.exception.InvalidPurchaseOperationException;
import com.inventory.management.exception.PurchaseNotFoundException;

import com.inventory.management.repository.PaymentRepository;
import com.inventory.management.repository.PurchaseInvoiceRepository;
import com.inventory.management.repository.PurchaseRepository;
import com.inventory.management.repository.SupplierCreditTransactionRepository;

import com.inventory.management.util.BusinessCodeGenerator;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional
public class PurchaseInvoiceService {

    private static final BigDecimal ZERO = BigDecimal.ZERO;

    private static final SupplierCreditTransactionType APPLIED =
            SupplierCreditTransactionType.CREDIT_APPLIED;

    private static final SupplierCreditTransactionType REVERSED =
            SupplierCreditTransactionType.CREDIT_APPLICATION_REVERSED;

    private static final List<SupplierCreditTransactionType> CREDIT_TYPES =
            List.of(APPLIED, REVERSED);

    private final PurchaseInvoiceRepository purchaseInvoiceRepository;
    private final PurchaseRepository purchaseRepository;
    private final PaymentRepository paymentRepository;
    private final SupplierCreditTransactionRepository supplierCreditTransactionRepository;
    private final BusinessCodeGenerator businessCodeGenerator;

    public PurchaseInvoiceService(
            PurchaseInvoiceRepository purchaseInvoiceRepository,
            PurchaseRepository purchaseRepository,
            PaymentRepository paymentRepository,
            SupplierCreditTransactionRepository supplierCreditTransactionRepository,
            BusinessCodeGenerator businessCodeGenerator
    ) {
        this.purchaseInvoiceRepository = purchaseInvoiceRepository;
        this.purchaseRepository = purchaseRepository;
        this.paymentRepository = paymentRepository;
        this.supplierCreditTransactionRepository =
                supplierCreditTransactionRepository;
        this.businessCodeGenerator = businessCodeGenerator;
    }

    // ========================================
    // CREATE PURCHASE INVOICE
    // ========================================

    public PurchaseInvoiceResponse createInvoiceFromPurchase(
            Long purchaseId
    ) {

        Purchase purchase = purchaseRepository.findByIdForUpdate(purchaseId)
                .orElseThrow(() -> new PurchaseNotFoundException(
                        "Purchase not found with ID: " + purchaseId
                ));

        if (purchase.getStatus() != PurchaseStatus.RECEIVED) {
            throw new InvalidPurchaseOperationException(
                    "Only RECEIVED purchases can generate invoices"
            );
        }

        if (purchaseInvoiceRepository.existsByPurchase_Id(purchaseId)) {
            throw new InvalidPurchaseOperationException(
                    "An invoice already exists for this purchase"
            );
        }

        Supplier supplier = purchase.getSupplier();

        PurchaseInvoice invoice = new PurchaseInvoice();

        invoice.setInvoiceNumber(
                businessCodeGenerator.nextCode(
                        "PURCHASE_INVOICE",
                        "PINV"
                )
        );

        invoice.setPurchase(purchase);
        invoice.setInvoiceDate(LocalDate.now());
        invoice.setStatus(PurchaseInvoiceStatus.UNPAID);

        invoice.setSupplierCode(supplier.getSupplierCode());
        invoice.setSupplierName(supplier.getSupplierName());
        invoice.setSupplierContactPerson(supplier.getContactPerson());
        invoice.setSupplierPhone(supplier.getPhone());
        invoice.setSupplierEmail(supplier.getEmail());
        invoice.setSupplierAddress(supplier.getAddress());

        invoice.setTotalAmount(purchase.getTotalAmount());

        for (PurchaseItem purchaseItem : purchase.getItems()) {

            PurchaseInvoiceItem invoiceItem =
                    new PurchaseInvoiceItem();

            invoiceItem.setInvoice(invoice);

            String productCode =
                    purchaseItem.getProductCodeSnapshot();

            String productName =
                    purchaseItem.getProductNameSnapshot();

            if (productCode == null || productCode.isBlank()) {
                productCode =
                        purchaseItem.getProduct().getProductCode();
            }

            if (productName == null || productName.isBlank()) {
                productName =
                        purchaseItem.getProduct().getProductName();
            }

            invoiceItem.setProductCode(productCode);
            invoiceItem.setProductName(productName);
            invoiceItem.setQuantity(purchaseItem.getQuantity());
            invoiceItem.setUnitCost(purchaseItem.getUnitCost());
            invoiceItem.setSubtotal(purchaseItem.getSubtotal());

            invoice.getItems().add(invoiceItem);
        }

        PurchaseInvoice savedInvoice =
                purchaseInvoiceRepository.save(invoice);

        return convertToResponse(savedInvoice);
    }

    // ========================================
    // GET ALL PURCHASE INVOICES - OPTIMIZED
    // ========================================

    @Transactional(readOnly = true)
    public List<PurchaseInvoiceResponse> getAllInvoices() {

        List<PurchaseInvoice> invoices =
                purchaseInvoiceRepository.findAllWithDetails();

        if (invoices.isEmpty()) {
            return List.of();
        }

        List<Long> invoiceIds = invoices.stream()
                .map(PurchaseInvoice::getId)
                .toList();

        Map<Long, BigDecimal> paidAmounts =
                toAmountMap(
                        paymentRepository.getPurchaseInvoicePaymentTotals(
                                invoiceIds
                        )
                );

        Map<Long, BigDecimal> creditAmounts =
                toAmountMap(
                        supplierCreditTransactionRepository
                                .getPurchaseInvoiceCreditTotals(
                                        invoiceIds,
                                        APPLIED,
                                        REVERSED,
                                        CREDIT_TYPES
                                )
                );

        return invoices.stream()
                .map(invoice -> convertToResponse(
                        invoice,
                        paidAmounts.getOrDefault(invoice.getId(), ZERO),
                        creditAmounts.getOrDefault(invoice.getId(), ZERO)
                ))
                .toList();
    }

    // ========================================
    // GET ONE PURCHASE INVOICE
    // ========================================

    @Transactional(readOnly = true)
    public PurchaseInvoiceResponse getInvoiceById(Long invoiceId) {

        PurchaseInvoice invoice =
                purchaseInvoiceRepository.findById(invoiceId)
                        .orElseThrow(() ->
                                new InvalidPurchaseOperationException(
                                        "Purchase invoice not found with ID: "
                                                + invoiceId
                                )
                        );

        return convertToResponse(invoice);
    }

    @Transactional(readOnly = true)
    public PurchaseInvoiceResponse getInvoiceByPurchaseId(
            Long purchaseId
    ) {

        PurchaseInvoice invoice =
                purchaseInvoiceRepository.findByPurchase_Id(purchaseId)
                        .orElseThrow(() ->
                                new InvalidPurchaseOperationException(
                                        "Purchase invoice not found for purchase ID: "
                                                + purchaseId
                                )
                        );

        return convertToResponse(invoice);
    }

    // ========================================
    // SINGLE INVOICE CALCULATIONS
    // ========================================

    private BigDecimal getTotalPaid(Long invoiceId) {

        BigDecimal totalPaid =
                paymentRepository.getTotalPurchaseInvoicePayments(
                        invoiceId
                );

        return safeAmount(totalPaid);
    }

    private BigDecimal getTotalCreditApplied(Long invoiceId) {

        List<SupplierCreditTransactionType> types = CREDIT_TYPES;

        List<Object[]> rows =
                supplierCreditTransactionRepository
                        .getPurchaseInvoiceCreditTotals(
                                List.of(invoiceId),
                                APPLIED,
                                REVERSED,
                                types
                        );

        if (rows.isEmpty()) {
            return ZERO;
        }

        return toBigDecimal(rows.getFirst()[1]).max(ZERO);
    }

    // ========================================
    // RESPONSE CONVERSION
    // ========================================

    private PurchaseInvoiceResponse convertToResponse(
            PurchaseInvoice invoice
    ) {

        return convertToResponse(
                invoice,
                getTotalPaid(invoice.getId()),
                getTotalCreditApplied(invoice.getId())
        );
    }

    private PurchaseInvoiceResponse convertToResponse(
            PurchaseInvoice invoice,
            BigDecimal paidAmount,
            BigDecimal creditAmount
    ) {

        PurchaseInvoiceResponse response =
                new PurchaseInvoiceResponse();

        response.setId(invoice.getId());
        response.setInvoiceNumber(invoice.getInvoiceNumber());

        response.setPurchaseId(invoice.getPurchase().getId());

        response.setPurchaseNumber(
                invoice.getPurchase().getPurchaseNumber()
        );

        response.setInvoiceDate(invoice.getInvoiceDate());

        response.setSupplierCode(invoice.getSupplierCode());
        response.setSupplierName(invoice.getSupplierName());
        response.setSupplierContactPerson(
                invoice.getSupplierContactPerson()
        );
        response.setSupplierPhone(invoice.getSupplierPhone());
        response.setSupplierEmail(invoice.getSupplierEmail());
        response.setSupplierAddress(invoice.getSupplierAddress());

        BigDecimal totalAmount =
                safeAmount(invoice.getTotalAmount());

        BigDecimal totalPaid =
                safeAmount(paidAmount);

        BigDecimal totalCreditApplied =
                safeAmount(creditAmount);

        BigDecimal outstandingAmount =
                calculateOutstanding(
                        totalAmount,
                        totalPaid,
                        totalCreditApplied
                );

        PurchaseInvoiceStatus calculatedStatus =
                calculateStatus(
                        totalAmount,
                        totalPaid,
                        totalCreditApplied,
                        outstandingAmount
                );

        response.setTotalAmount(totalAmount);
        response.setTotalPaid(totalPaid);
        response.setTotalCreditApplied(totalCreditApplied);
        response.setOutstandingAmount(outstandingAmount);
        response.setStatus(calculatedStatus);

        List<PurchaseInvoiceItemResponse> items =
                invoice.getItems()
                        .stream()
                        .map(item -> {

                            PurchaseInvoiceItemResponse itemResponse =
                                    new PurchaseInvoiceItemResponse();

                            itemResponse.setId(item.getId());
                            itemResponse.setProductCode(
                                    item.getProductCode()
                            );
                            itemResponse.setProductName(
                                    item.getProductName()
                            );
                            itemResponse.setQuantity(
                                    item.getQuantity()
                            );
                            itemResponse.setUnitCost(
                                    item.getUnitCost()
                            );
                            itemResponse.setSubtotal(
                                    item.getSubtotal()
                            );

                            return itemResponse;
                        })
                        .toList();

        response.setItems(items);

        return response;
    }

    // ========================================
    // OUTSTANDING CALCULATION
    // ========================================

    private BigDecimal calculateOutstanding(
            BigDecimal totalAmount,
            BigDecimal totalPaid,
            BigDecimal totalCreditApplied
    ) {

        return safeAmount(totalAmount)
                .subtract(safeAmount(totalPaid))
                .subtract(safeAmount(totalCreditApplied))
                .max(ZERO);
    }

    // ========================================
    // STATUS CALCULATION
    // ========================================

    private PurchaseInvoiceStatus calculateStatus(
            BigDecimal totalAmount,
            BigDecimal totalPaid,
            BigDecimal totalCreditApplied,
            BigDecimal outstanding
    ) {

        boolean hasPayment =
                totalPaid.compareTo(ZERO) > 0;

        boolean hasCredit =
                totalCreditApplied.compareTo(ZERO) > 0;

        boolean fullySettled =
                outstanding.compareTo(ZERO) <= 0;

        if (fullySettled) {

            if (hasPayment && hasCredit) {
                return PurchaseInvoiceStatus.SETTLED;
            }

            if (hasCredit) {
                return PurchaseInvoiceStatus.CREDITED;
            }

            return PurchaseInvoiceStatus.PAID;
        }

        if (hasPayment && hasCredit) {
            return PurchaseInvoiceStatus.PARTIALLY_SETTLED;
        }

        if (hasCredit) {
            return PurchaseInvoiceStatus.PARTIALLY_CREDITED;
        }

        if (hasPayment) {
            return PurchaseInvoiceStatus.PARTIALLY_PAID;
        }

        return PurchaseInvoiceStatus.UNPAID;
    }

    // ========================================
    // AGGREGATE RESULT CONVERSION
    // ========================================

    private Map<Long, BigDecimal> toAmountMap(
            List<Object[]> rows
    ) {

        Map<Long, BigDecimal> result = new HashMap<>();

        for (Object[] row : rows) {

            if (row == null || row.length < 2 || row[0] == null) {
                continue;
            }

            Long id = ((Number) row[0]).longValue();

            result.put(
                    id,
                    toBigDecimal(row[1])
            );
        }

        return result;
    }

    private BigDecimal toBigDecimal(Object value) {

        if (value == null) {
            return ZERO;
        }

        if (value instanceof BigDecimal decimal) {
            return decimal;
        }

        return new BigDecimal(value.toString());
    }

    private BigDecimal safeAmount(BigDecimal amount) {
        return amount != null ? amount : ZERO;
    }
}