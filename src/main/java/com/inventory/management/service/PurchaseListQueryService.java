
package com.inventory.management.service;

import com.inventory.management.dto.response.PurchaseItemResponse;
import com.inventory.management.dto.response.PurchaseResponse;
import com.inventory.management.entity.Purchase;
import com.inventory.management.entity.PurchaseItem;
import com.inventory.management.enums.PurchaseStatus;
import com.inventory.management.repository.PurchaseReadRepository;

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
public class PurchaseListQueryService {

    private final PurchaseReadRepository repository;

    public PurchaseListQueryService(PurchaseReadRepository repository) {
        this.repository = repository;
    }

    public Page<PurchaseResponse> getPage(
            int page,
            int size,
            String keyword,
            String status
    ) {
        validatePagination(page, size);

        String search = keyword == null ? "" : keyword.trim();

        PurchaseStatus selectedStatus = null;

        if (status != null
                && !status.isBlank()
                && !"ALL".equalsIgnoreCase(status)) {

            selectedStatus = PurchaseStatus.valueOf(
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

        List<Purchase> loaded = repository.findDetailsByIdIn(
                idPage.getContent()
        );

        Map<Long, Purchase> purchasesById = new HashMap<>();

        for (Purchase purchase : loaded) {
            purchasesById.put(purchase.getId(), purchase);
        }

        List<PurchaseResponse> content = new ArrayList<>();

        // Restore the exact order of the paginated ID query.
        for (Long id : idPage.getContent()) {
            Purchase purchase = purchasesById.get(id);

            if (purchase != null) {
                content.add(toResponse(purchase));
            }
        }

        return new PageImpl<>(
                content,
                pageable,
                idPage.getTotalElements()
        );
    }

    public Map<String, Object> getSummary() {
        long totalPurchases = 0;
        long draftPurchases = 0;
        long partialPurchases = 0;
        long receivedPurchases = 0;

        for (Object[] row : repository.getSummaryRows()) {
            PurchaseStatus status = (PurchaseStatus) row[0];

            long count = ((Number) row[1]).longValue();

            totalPurchases += count;

            if (status == PurchaseStatus.DRAFT) {
                draftPurchases += count;
            }

            if (status == PurchaseStatus.PARTIALLY_RECEIVED) {
                partialPurchases += count;
            }

            if (status == PurchaseStatus.RECEIVED) {
                receivedPurchases += count;
            }
        }

        Map<String, Object> result = new LinkedHashMap<>();

        result.put("totalPurchases", totalPurchases);
        result.put("draftPurchases", draftPurchases);
        result.put("partialPurchases", partialPurchases);
        result.put("receivedPurchases", receivedPurchases);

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

    private PurchaseResponse toResponse(Purchase purchase) {
        PurchaseResponse response = new PurchaseResponse();

        response.setId(purchase.getId());
        response.setPurchaseNumber(purchase.getPurchaseNumber());
        response.setSupplierId(purchase.getSupplier().getId());
        response.setSupplierName(
                purchase.getSupplier().getSupplierName()
        );
        response.setPurchaseDate(purchase.getPurchaseDate());
        response.setTotalAmount(purchase.getTotalAmount());
        response.setStatus(purchase.getStatus());

        List<PurchaseItemResponse> items = new ArrayList<>();

        for (PurchaseItem item : purchase.getItems()) {
            PurchaseItemResponse itemResponse =
                    new PurchaseItemResponse();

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
            itemResponse.setReceivedQuantity(
                    item.getReceivedQuantity()
            );
            itemResponse.setRemainingQuantity(
                    item.getRemainingQuantity()
            );
            itemResponse.setUnitCost(item.getUnitCost());
            itemResponse.setSubtotal(item.getSubtotal());

            items.add(itemResponse);
        }

        response.setItems(items);

        return response;
    }
}
