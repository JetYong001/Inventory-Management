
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

    /**
     * Lock one stock movement for cancellation.
     *
     * Native SQL avoids Hibernate generating:
     * FOR UPDATE OF sm1_0
     *
     * This is compatible with TiDB 8.5.3.
     */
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
