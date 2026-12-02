
package com.inventory.management.repository;

import com.inventory.management.entity.PurchaseInvoice;
import com.inventory.management.enums.PurchaseInvoiceStatus;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PurchaseInvoiceRepository
        extends JpaRepository<PurchaseInvoice, Long> {

    boolean existsByPurchase_Id(Long purchaseId);

    boolean existsByInvoiceNumber(String invoiceNumber);

    List<PurchaseInvoice> findAllByStatusOrderByInvoiceDateDesc(
            PurchaseInvoiceStatus status
    );

    Optional<PurchaseInvoice> findByPurchase_Id(Long purchaseId);

    Optional<PurchaseInvoice> findByInvoiceNumber(String invoiceNumber);

    // No SELECT FOR UPDATE
    @Query("""
            SELECT invoice
            FROM PurchaseInvoice invoice
            WHERE invoice.id = :id
            """)
    Optional<PurchaseInvoice> findByIdForUpdate(
            @Param("id") Long id
    );

    @EntityGraph(attributePaths = {
            "purchase",
            "items"
    })
    @Query("""
            SELECT DISTINCT invoice
            FROM PurchaseInvoice invoice
            ORDER BY invoice.invoiceDate DESC
            """)
    List<PurchaseInvoice> findAllWithDetails();
}
