package com.inventory.management.repository;

import com.inventory.management.entity.StockMovement;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface StockMovementRepository
        extends JpaRepository<StockMovement, Long> {

    List<StockMovement> findByProductIdOrderByCreatedAtDesc(Long productId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
        SELECT movement
        FROM StockMovement movement
        WHERE movement.id = :movementId
        """)
    Optional<StockMovement> findByIdForUpdate(
            @Param("movementId") Long movementId
    );
}