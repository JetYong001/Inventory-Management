
package com.inventory.management.repository;

import com.inventory.management.entity.Sales;
import com.inventory.management.enums.SalesStatus;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.repository.Repository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface SalesReadRepository extends Repository<Sales, Long> {

    @Query(
            value = """
            SELECT s.id
            FROM Sales s
            LEFT JOIN s.customer c
            LEFT JOIN s.items i
            WHERE
                (:status IS NULL OR s.status = :status)
                AND (
                    :keyword = ''
                    OR LOWER(s.salesNumber) LIKE LOWER(CONCAT('%', :keyword, '%'))
                    OR LOWER(c.customerName) LIKE LOWER(CONCAT('%', :keyword, '%'))
                    OR LOWER(COALESCE(i.productCodeSnapshot, ''))
                        LIKE LOWER(CONCAT('%', :keyword, '%'))
                    OR LOWER(COALESCE(i.productNameSnapshot, ''))
                        LIKE LOWER(CONCAT('%', :keyword, '%'))
                )
            GROUP BY s.id, s.salesDate
            ORDER BY s.salesDate DESC, s.id DESC
            """,
            countQuery = """
            SELECT COUNT(DISTINCT s.id)
            FROM Sales s
            LEFT JOIN s.customer c
            LEFT JOIN s.items i
            WHERE
                (:status IS NULL OR s.status = :status)
                AND (
                    :keyword = ''
                    OR LOWER(s.salesNumber) LIKE LOWER(CONCAT('%', :keyword, '%'))
                    OR LOWER(c.customerName) LIKE LOWER(CONCAT('%', :keyword, '%'))
                    OR LOWER(COALESCE(i.productCodeSnapshot, ''))
                        LIKE LOWER(CONCAT('%', :keyword, '%'))
                    OR LOWER(COALESCE(i.productNameSnapshot, ''))
                        LIKE LOWER(CONCAT('%', :keyword, '%'))
                )
            """
    )
    Page<Long> findPageIds(
            @Param("keyword") String keyword,
            @Param("status") SalesStatus status,
            Pageable pageable
    );

    @EntityGraph(attributePaths = {
            "customer",
            "items",
            "items.product"
    })
    @Query("""
        SELECT DISTINCT s
        FROM Sales s
        WHERE s.id IN :ids
        """)
    List<Sales> findDetailsByIdIn(
            @Param("ids") Collection<Long> ids
    );

    @Query("""
        SELECT s.status, COUNT(s), SUM(s.totalAmount)
        FROM Sales s
        GROUP BY s.status
        """)
    List<Object[]> getSummaryRows();
}
