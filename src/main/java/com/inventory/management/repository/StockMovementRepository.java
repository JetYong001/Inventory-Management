
package com.inventory.management.repository;

import com.inventory.management.entity.StockMovement;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface StockMovementRepository
        extends JpaRepository<StockMovement, Long> {

    List<StockMovement> findByProductIdOrderByCreatedAtDesc(
            Long productId
    );

    @Query(
            value = """
            SELECT *
            FROM stock_movements
            WHERE id = :movementId
            FOR UPDATE
            """,
            nativeQuery = true
    )
    Optional<StockMovement> findByIdForUpdate(
            @Param("movementId") Long movementId
    );
}
