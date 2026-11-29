
package com.inventory.management.repository;

import com.inventory.management.entity.PurchaseCreditNote;

import org.jspecify.annotations.NonNull;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PurchaseCreditNoteRepository
        extends JpaRepository<PurchaseCreditNote, Long> {

    boolean existsByPurchaseReturnId(Long purchaseReturnId);

    @Override
    @EntityGraph(attributePaths = {
            "purchaseReturn",
            "purchaseInvoice"
    })
    List<PurchaseCreditNote> findAll();

    @Override
    @EntityGraph(attributePaths = {
            "purchaseReturn",
            "purchaseInvoice"
    })
    Optional<PurchaseCreditNote> findById(@NonNull Long id);

    @EntityGraph(attributePaths = {
            "purchaseReturn",
            "purchaseInvoice"
    })
    Optional<PurchaseCreditNote> findByCreditNoteNumber(
            String creditNoteNumber
    );

    @EntityGraph(attributePaths = {
            "purchaseReturn",
            "purchaseInvoice"
    })
    List<PurchaseCreditNote> findByPurchaseInvoiceId(
            Long purchaseInvoiceId
    );
}
