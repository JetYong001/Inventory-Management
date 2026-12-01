
package com.inventory.management.repository;

import com.inventory.management.entity.Product;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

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

    /*
     * Inventory summary:
     * Let TiDB calculate totals instead of loading every Product entity.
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
}
