
package com.inventory.management.service;

import com.inventory.management.dto.response.SalesItemResponse;
import com.inventory.management.dto.response.SalesResponse;
import com.inventory.management.entity.Sales;
import com.inventory.management.entity.SalesItem;
import com.inventory.management.enums.SalesStatus;
import com.inventory.management.repository.SalesReadRepository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional(readOnly = true)
public class SalesListQueryService {

    private final SalesReadRepository repository;

    public SalesListQueryService(SalesReadRepository repository) {
        this.repository = repository;
    }

    public Page<SalesResponse> getPage(
            int page,
            int size,
            String keyword,
            String status
    ) {
        validatePagination(page, size);

        String search = keyword == null ? "" : keyword.trim();

        SalesStatus selectedStatus = null;

        if (status != null
                && !status.isBlank()
                && !"ALL".equalsIgnoreCase(status)) {

            selectedStatus = SalesStatus.valueOf(
                    status.trim().toUpperCase(java.util.Locale.ROOT)
            );
        }

        PageRequest pageable = PageRequest.of(page, size);

        Page<Long> idPage = repository.findPageIds(
                search,
                selectedStatus,
                pageable
        );

        if (idPage.isEmpty()) {
            return new PageImpl<>(
                    List.of(),
                    pageable,
                    idPage.getTotalElements()
            );
        }

        List<Sales> loaded = repository.findDetailsByIdIn(
                idPage.getContent()
        );

        Map<Long, Sales> salesById = new HashMap<>();

        for (Sales sales : loaded) {
            salesById.put(sales.getId(), sales);
        }

        List<SalesResponse> content = new ArrayList<>();

        // Restore the exact order of the paginated ID query.
        for (Long id : idPage.getContent()) {
            Sales sales = salesById.get(id);

            if (sales != null) {
                content.add(toResponse(sales));
            }
        }

        return new PageImpl<>(
                content,
                pageable,
                idPage.getTotalElements()
        );
    }

    public Map<String, Object> getSummary() {
        long totalOrders = 0;
        long draftOrders = 0;
        long completedOrders = 0;

        BigDecimal salesRevenue = BigDecimal.ZERO;

        for (Object[] row : repository.getSummaryRows()) {
            SalesStatus status = (SalesStatus) row[0];

            long count = ((Number) row[1]).longValue();

            BigDecimal amount = row[2] instanceof BigDecimal value
                    ? value
                    : BigDecimal.ZERO;

            totalOrders += count;

            if (status == SalesStatus.DRAFT) {
                draftOrders += count;
            }

            if (status == SalesStatus.COMPLETED) {
                completedOrders += count;
                salesRevenue = salesRevenue.add(amount);
            }
        }

        Map<String, Object> result = new LinkedHashMap<>();

        result.put("totalOrders", totalOrders);
        result.put("draftOrders", draftOrders);
        result.put("completedOrders", completedOrders);
        result.put("salesRevenue", salesRevenue);

        return result;
    }

    private void validatePagination(int page, int size) {
        if (page < 0) {
            throw new IllegalArgumentException(
                    "Page cannot be negative"
            );
        }

        if (size < 1 || size > 50) {
            throw new IllegalArgumentException(
                    "Page size must be between 1 and 50"
            );
        }
    }

    private SalesResponse toResponse(Sales sales) {
        SalesResponse response = new SalesResponse();

        response.setId(sales.getId());
        response.setSalesNumber(sales.getSalesNumber());
        response.setCustomerId(sales.getCustomer().getId());
        response.setCustomerName(
                sales.getCustomer().getCustomerName()
        );
        response.setSalesDate(sales.getSalesDate());
        response.setTotalAmount(sales.getTotalAmount());
        response.setStatus(sales.getStatus());

        List<SalesItemResponse> items = new ArrayList<>();

        for (SalesItem item : sales.getItems()) {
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

            items.add(itemResponse);
        }

        response.setItems(items);

        return response;
    }
}
