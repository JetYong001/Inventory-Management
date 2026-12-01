
package com.inventory.management.repository;

import com.inventory.management.entity.Purchase;
import com.inventory.management.enums.PurchaseStatus;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface PurchaseRepository extends JpaRepository<Purchase, Long> {

    boolean existsByPurchaseNumber(String purchaseNumber);

    @Query(
            value = "SELECT * FROM purchases WHERE id = :id FOR UPDATE",
            nativeQuery = true
    )
    Optional<Purchase> findByIdForUpdate(@Param("id") Long id);

    List<Purchase> findByStatusInAndPurchaseDateBetweenOrderByPurchaseDateAsc(
            List<PurchaseStatus> statuses,
            LocalDateTime startDate,
            LocalDateTime endDate
    );

    /*
     * Fetch supplier, purchase items and item products together.
     * Reduces repeated lazy-loading queries when listing purchases.
     */
    @EntityGraph(attributePaths = {
            "supplier",
            "items",
            "items.product"
    })
    @Query("SELECT DISTINCT p FROM Purchase p")
    List<Purchase> findAllWithDetails();
}
