package com.inventory.management.repository;

import com.inventory.management.entity.Product;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface ProductRepository extends JpaRepository<Product, Long> {

    boolean existsByProductCode(String productCode);

    boolean existsByCategory_Id(Long categoryId);

    Page<Product> findAllByActiveTrue(Pageable pageable);

    Page<Product> findAllByActiveFalse(Pageable pageable);

    Optional<Product> findByIdAndActiveTrue(Long id);

    @Query("""
            SELECT p
            FROM Product p
            WHERE (
                :active IS NULL
                OR p.active = :active
            )
            AND (
                LOWER(p.productCode) LIKE LOWER(CONCAT('%', :keyword, '%'))
                OR LOWER(p.productName) LIKE LOWER(CONCAT('%', :keyword, '%'))
            )
            """)
    Page<Product> searchProducts(
            @Param("keyword") String keyword,
            @Param("active") Boolean active,
            Pageable pageable
    );

    List<Product> findAllByOrderByProductNameAsc();

    @Query(
            value = "SELECT * FROM products WHERE id = :productId FOR UPDATE",
            nativeQuery = true
    )
    Optional<Product> findByIdForUpdate(
            @Param("productId") Long productId
    );

    /**
     * Existing inventory summary.
     * Retained because other pages or services may still use this method.
     */
    @Query(value = """
            SELECT
                CAST(COUNT(*) AS SIGNED) AS totalProducts,

                CAST(COUNT(CASE WHEN active = 1 THEN 1 END) AS SIGNED)
                    AS activeProducts,

                CAST(COUNT(CASE WHEN active = 0 THEN 1 END) AS SIGNED)
                    AS inactiveProducts,

                CAST(COALESCE(SUM(COALESCE(quantity, 0)), 0) AS SIGNED)
                    AS totalStockQuantity,

                CAST(
                    COALESCE(
                        SUM(
                            COALESCE(cost_price, 0)
                            * COALESCE(quantity, 0)
                        ),
                        0
                    ) AS DECIMAL(18, 2)
                ) AS totalInventoryValue,

                CAST(COUNT(
                    CASE
                        WHEN active = 1
                         AND COALESCE(quantity, 0) > 0
                         AND COALESCE(quantity, 0) <= COALESCE(minimum_stock, 0)
                        THEN 1
                    END
                ) AS SIGNED) AS lowStockCount,

                CAST(COUNT(
                    CASE
                        WHEN active = 1
                         AND COALESCE(quantity, 0) = 0
                        THEN 1
                    END
                ) AS SIGNED) AS outOfStockCount

            FROM products
            """, nativeQuery = true)
    ProductInventorySummaryProjection getInventorySummary();

    /**
     * One database round trip for the Dashboard.
     *
     * Row types:
     * INVENTORY - current inventory counters and value.
     * SALES - daily total for completed sales within the requested period.
     * PURCHASES - daily total for received/partially received purchases.
     *
     * Sales and purchase item collections are intentionally not loaded here.
     */
    @Query(value = """
            SELECT
                'INVENTORY' AS rowType,
                CAST(NULL AS CHAR(10)) AS period,

                CAST(
                    COALESCE(SUM(COALESCE(quantity, 0)), 0)
                    AS SIGNED
                ) AS totalStockQuantity,

                CAST(
                    COALESCE(
                        SUM(
                            COALESCE(cost_price, 0)
                            * COALESCE(quantity, 0)
                        ),
                        0
                    )
                    AS DECIMAL(18, 2)
                ) AS totalInventoryValue,

                CAST(COUNT(*) AS SIGNED) AS totalProducts,

                CAST(
                    COALESCE(
                        SUM(
                            CASE
                                WHEN COALESCE(quantity, 0) > 0
                                 AND COALESCE(quantity, 0) > COALESCE(minimum_stock, 0)
                                THEN 1
                                ELSE 0
                            END
                        ),
                        0
                    )
                    AS SIGNED
                ) AS inStockCount,

                CAST(
                    COALESCE(
                        SUM(
                            CASE
                                WHEN COALESCE(quantity, 0) > 0
                                 AND COALESCE(quantity, 0) <= COALESCE(minimum_stock, 0)
                                THEN 1
                                ELSE 0
                            END
                        ),
                        0
                    )
                    AS SIGNED
                ) AS lowStockCount,

                CAST(
                    COALESCE(
                        SUM(
                            CASE
                                WHEN COALESCE(quantity, 0) <= 0
                                THEN 1
                                ELSE 0
                            END
                        ),
                        0
                    )
                    AS SIGNED
                ) AS outOfStockCount,

                CAST(0 AS DECIMAL(18, 2)) AS amount

            FROM products

            UNION ALL

            SELECT
                'SALES' AS rowType,
                DATE_FORMAT(s.sales_date, '%Y-%m-%d') AS period,

                CAST(NULL AS SIGNED) AS totalStockQuantity,
                CAST(NULL AS DECIMAL(18, 2)) AS totalInventoryValue,
                CAST(NULL AS SIGNED) AS totalProducts,
                CAST(NULL AS SIGNED) AS inStockCount,
                CAST(NULL AS SIGNED) AS lowStockCount,
                CAST(NULL AS SIGNED) AS outOfStockCount,

                CAST(
                    COALESCE(SUM(s.total_amount), 0)
                    AS DECIMAL(18, 2)
                ) AS amount

            FROM sales s

            WHERE s.status = 'COMPLETED'
              AND s.sales_date >= :startDate
              AND s.sales_date <= :endDate

            GROUP BY DATE_FORMAT(s.sales_date, '%Y-%m-%d')

            UNION ALL

            SELECT
                'PURCHASES' AS rowType,
                DATE_FORMAT(p.purchase_date, '%Y-%m-%d') AS period,

                CAST(NULL AS SIGNED) AS totalStockQuantity,
                CAST(NULL AS DECIMAL(18, 2)) AS totalInventoryValue,
                CAST(NULL AS SIGNED) AS totalProducts,
                CAST(NULL AS SIGNED) AS inStockCount,
                CAST(NULL AS SIGNED) AS lowStockCount,
                CAST(NULL AS SIGNED) AS outOfStockCount,

                CAST(
                    COALESCE(SUM(p.total_amount), 0)
                    AS DECIMAL(18, 2)
                ) AS amount

            FROM purchases p

            WHERE p.status IN ('RECEIVED', 'PARTIALLY_RECEIVED')
              AND p.purchase_date >= :startDate
              AND p.purchase_date <= :endDate

            GROUP BY DATE_FORMAT(p.purchase_date, '%Y-%m-%d')
            """, nativeQuery = true)
    List<DashboardDataRowProjection> getDashboardData(
            @Param("startDate") LocalDateTime startDate,
            @Param("endDate") LocalDateTime endDate
    );

    @Query("""
        SELECT p
        FROM Product p
        WHERE (
            :active IS NULL
            OR p.active = :active
        )
        AND (
            :categoryId IS NULL
            OR p.category.id = :categoryId
        )
        AND (
            :keyword = ''
            OR LOWER(p.productCode)
                LIKE LOWER(CONCAT('%', :keyword, '%'))
            OR LOWER(p.productName)
                LIKE LOWER(CONCAT('%', :keyword, '%'))
        )
        """)
    Page<Product> searchProductsWithFilters(
            @Param("keyword") String keyword,
            @Param("active") Boolean active,
            @Param("categoryId") Long categoryId,
            Pageable pageable
    );
}
