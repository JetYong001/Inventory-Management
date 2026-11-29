package com.inventory.management.repository;

import com.inventory.management.entity.Purchase;
import com.inventory.management.enums.PurchaseStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface PurchaseRepository extends JpaRepository<Purchase, Long> {

    boolean existsByPurchaseNumber(String purchaseNumber);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Purchase p WHERE p.id = :id")
    Optional<Purchase> findByIdForUpdate(@Param("id") Long id);

    List<Purchase> findByStatusInAndPurchaseDateBetweenOrderByPurchaseDateAsc(
            List<PurchaseStatus> statuses,
            LocalDateTime startDate,
            LocalDateTime endDate
    );
}