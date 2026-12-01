
package com.inventory.management.repository;

import com.inventory.management.entity.Sales;
import com.inventory.management.enums.SalesStatus;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface SalesRepository extends JpaRepository<Sales, Long> {

    boolean existsBySalesNumber(String salesNumber);

    @Query(
            value = "SELECT * FROM sales WHERE id = :id FOR UPDATE",
            nativeQuery = true
    )
    Optional<Sales> findByIdForUpdate(@Param("id") Long id);

    List<Sales> findByStatusAndSalesDateBetweenOrderBySalesDateAsc(
            SalesStatus status,
            LocalDateTime startDate,
            LocalDateTime endDate
    );

    /*
     * Fetch customer, sales items and item products together.
     * Reduces repeated lazy-loading queries when listing sales.
     */
    @EntityGraph(attributePaths = {
            "customer",
            "items",
            "items.product"
    })
    @Query("SELECT DISTINCT s FROM Sales s")
    List<Sales> findAllWithDetails();
}
