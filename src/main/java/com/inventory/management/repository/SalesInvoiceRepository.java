
package com.inventory.management.repository;

import com.inventory.management.entity.SalesInvoice;
import com.inventory.management.enums.SalesInvoiceStatus;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface SalesInvoiceRepository
        extends JpaRepository<SalesInvoice, Long> {

    boolean existsBySales_Id(Long salesId);

    boolean existsByInvoiceNumber(String invoiceNumber);

    List<SalesInvoice> findAllByStatusOrderByInvoiceDateDesc(
            SalesInvoiceStatus status
    );

    Optional<SalesInvoice> findBySales_Id(Long salesId);

    Optional<SalesInvoice> findByInvoiceNumber(String invoiceNumber);

    // No SELECT FOR UPDATE
    @Query("""
            SELECT invoice
            FROM SalesInvoice invoice
            WHERE invoice.id = :id
            """)
    Optional<SalesInvoice> findByIdForUpdate(
            @Param("id") Long id
    );

    @EntityGraph(attributePaths = {
            "sales",
            "items"
    })
    @Query("""
            SELECT DISTINCT invoice
            FROM SalesInvoice invoice
            ORDER BY invoice.invoiceDate DESC
            """)
    List<SalesInvoice> findAllWithDetails();
}
