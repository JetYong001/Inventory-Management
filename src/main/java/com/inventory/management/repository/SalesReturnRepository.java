
package com.inventory.management.repository;

import com.inventory.management.entity.SalesReturn;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface SalesReturnRepository
        extends JpaRepository<SalesReturn, Long> {

    boolean existsByReturnNumber(String returnNumber);

    Optional<SalesReturn> findByReturnNumber(String returnNumber);

    Optional<SalesReturn> findByIdempotencyKey(String idempotencyKey);

    List<SalesReturn> findBySales_IdOrderByReturnDateDesc(
            Long salesId
    );

    @Query(value = """
        SELECT
            p.id,
            p.sales_number,
            p.customer_name,
            p.sales_date,
            p.invoice_number,
            p.item_count,
            p.sold_quantity,
            p.returned_quantity,
            p.total_amount,
            CASE
                WHEN p.returned_quantity = 0
                    THEN 'NOT_RETURNED'
                WHEN p.sold_quantity > 0
                     AND p.returned_quantity >= p.sold_quantity
                    THEN 'RETURNED'
                ELSE 'PARTIAL'
            END AS return_status
        FROM (
            SELECT
                s.id,
                s.sales_number,
                c.customer_name,
                s.sales_date,
                inv.invoice_number,

                (
                    SELECT COUNT(*)
                    FROM sales_items si
                    WHERE si.sales_id = s.id
                ) AS item_count,

                (
                    SELECT COALESCE(SUM(si.quantity), 0)
                    FROM sales_items si
                    WHERE si.sales_id = s.id
                ) AS sold_quantity,

                (
                    SELECT COALESCE(SUM(sri.quantity), 0)
                    FROM sales_returns sr
                    INNER JOIN sales_return_items sri
                        ON sri.sales_return_id = sr.id
                    WHERE sr.sales_id = s.id
                ) AS returned_quantity,

                s.total_amount

            FROM sales s

            INNER JOIN customers c
                ON c.id = s.customer_id

            INNER JOIN sales_invoices inv
                ON inv.sales_id = s.id

            WHERE s.status = 'COMPLETED'

              AND (
                    :keyword = ''
                    OR LOWER(s.sales_number)
                        LIKE CONCAT('%', LOWER(:keyword), '%')
                    OR LOWER(c.customer_name)
                        LIKE CONCAT('%', LOWER(:keyword), '%')
                    OR LOWER(inv.invoice_number)
                        LIKE CONCAT('%', LOWER(:keyword), '%')
              )
        ) p

        WHERE
            :status = 'ALL'

            OR (
                :status = 'NOT_RETURNED'
                AND p.returned_quantity = 0
            )

            OR (
                :status = 'PARTIAL'
                AND p.returned_quantity > 0
                AND p.returned_quantity < p.sold_quantity
            )

            OR (
                :status = 'RETURNED'
                AND p.sold_quantity > 0
                AND p.returned_quantity >= p.sold_quantity
            )

        ORDER BY p.sales_date DESC, p.id DESC

        LIMIT :pageSize OFFSET :offset
        """, nativeQuery = true)
    List<Object[]> findSalesReturnPage(
            @Param("keyword") String keyword,
            @Param("status") String status,
            @Param("pageSize") int pageSize,
            @Param("offset") long offset
    );

    @Query(value = """
        SELECT COUNT(*)
        FROM (
            SELECT
                s.id,

                (
                    SELECT COALESCE(SUM(si.quantity), 0)
                    FROM sales_items si
                    WHERE si.sales_id = s.id
                ) AS sold_quantity,

                (
                    SELECT COALESCE(SUM(sri.quantity), 0)
                    FROM sales_returns sr
                    INNER JOIN sales_return_items sri
                        ON sri.sales_return_id = sr.id
                    WHERE sr.sales_id = s.id
                ) AS returned_quantity

            FROM sales s

            INNER JOIN customers c
                ON c.id = s.customer_id

            INNER JOIN sales_invoices inv
                ON inv.sales_id = s.id

            WHERE s.status = 'COMPLETED'

              AND (
                    :keyword = ''
                    OR LOWER(s.sales_number)
                        LIKE CONCAT('%', LOWER(:keyword), '%')
                    OR LOWER(c.customer_name)
                        LIKE CONCAT('%', LOWER(:keyword), '%')
                    OR LOWER(inv.invoice_number)
                        LIKE CONCAT('%', LOWER(:keyword), '%')
              )
        ) p

        WHERE
            :status = 'ALL'

            OR (
                :status = 'NOT_RETURNED'
                AND p.returned_quantity = 0
            )

            OR (
                :status = 'PARTIAL'
                AND p.returned_quantity > 0
                AND p.returned_quantity < p.sold_quantity
            )

            OR (
                :status = 'RETURNED'
                AND p.sold_quantity > 0
                AND p.returned_quantity >= p.sold_quantity
            )
        """, nativeQuery = true)
    long countSalesReturnPage(
            @Param("keyword") String keyword,
            @Param("status") String status
    );

    @Query(value = """
        SELECT

            (
                SELECT COUNT(*)
                FROM sales s
                INNER JOIN sales_invoices inv
                    ON inv.sales_id = s.id
                WHERE s.status = 'COMPLETED'
            ),

            (
                SELECT COUNT(*)
                FROM sales_returns
            ),

            (
                SELECT COALESCE(SUM(quantity), 0)
                FROM sales_return_items
            ),

            (
                SELECT COALESCE(SUM(total_amount), 0)
                FROM sales_returns
            )
        """, nativeQuery = true)
    List<Object[]> getSalesReturnSummary();
}
