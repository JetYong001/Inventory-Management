
package com.inventory.management.repository;

import com.inventory.management.entity.Purchase;
import com.inventory.management.enums.PurchaseStatus;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.repository.Repository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface PurchaseReadRepository extends Repository<Purchase, Long> {

    @Query(
            value = """
            SELECT p.id
            FROM Purchase p
            LEFT JOIN p.supplier s
            LEFT JOIN p.items i
            WHERE
                (:status IS NULL OR p.status = :status)
                AND (
                    :keyword = ''
                    OR LOWER(p.purchaseNumber) LIKE LOWER(CONCAT('%', :keyword, '%'))
                    OR LOWER(s.supplierName) LIKE LOWER(CONCAT('%', :keyword, '%'))
                    OR LOWER(COALESCE(i.productCodeSnapshot, ''))
                        LIKE LOWER(CONCAT('%', :keyword, '%'))
                    OR LOWER(COALESCE(i.productNameSnapshot, ''))
                        LIKE LOWER(CONCAT('%', :keyword, '%'))
                )
            GROUP BY p.id, p.purchaseDate
            ORDER BY p.purchaseDate DESC, p.id DESC
            """,
            countQuery = """
            SELECT COUNT(DISTINCT p.id)
            FROM Purchase p
            LEFT JOIN p.supplier s
            LEFT JOIN p.items i
            WHERE
                (:status IS NULL OR p.status = :status)
                AND (
                    :keyword = ''
                    OR LOWER(p.purchaseNumber) LIKE LOWER(CONCAT('%', :keyword, '%'))
                    OR LOWER(s.supplierName) LIKE LOWER(CONCAT('%', :keyword, '%'))
                    OR LOWER(COALESCE(i.productCodeSnapshot, ''))
                        LIKE LOWER(CONCAT('%', :keyword, '%'))
                    OR LOWER(COALESCE(i.productNameSnapshot, ''))
                        LIKE LOWER(CONCAT('%', :keyword, '%'))
                )
            """
    )
    Page<Long> findPageIds(
            @Param("keyword") String keyword,
            @Param("status") PurchaseStatus status,
            Pageable pageable
    );

    @EntityGraph(attributePaths = {
            "supplier",
            "items",
            "items.product"
    })
    @Query("""
        SELECT DISTINCT p
        FROM Purchase p
        WHERE p.id IN :ids
        """)
    List<Purchase> findDetailsByIdIn(
            @Param("ids") Collection<Long> ids
    );

    @Query("""
        SELECT p.status, COUNT(p), SUM(p.totalAmount)
        FROM Purchase p
        GROUP BY p.status
        """)
    List<Object[]> getSummaryRows();
}
