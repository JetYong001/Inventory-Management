package com.inventory.management.repository;

import com.inventory.management.entity.SupplierCreditTransaction;
import com.inventory.management.enums.SupplierCreditTransactionType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface SupplierCreditTransactionRepository
        extends JpaRepository<SupplierCreditTransaction, Long> {

    List<SupplierCreditTransaction>
    findBySupplierIdOrderByCreatedAtDesc(Long supplierId);

    List<SupplierCreditTransaction>
    findByPurchaseInvoice_IdOrderByCreatedAtDesc(
            Long purchaseInvoiceId
    );

    List<SupplierCreditTransaction>
    findByPurchaseCreditNote_Id(Long purchaseCreditNoteId);

    Optional<SupplierCreditTransaction>
    findByReferenceNumberAndTransactionType(
            String referenceNumber,
            SupplierCreditTransactionType transactionType
    );

    boolean existsByPurchaseCreditNoteId(Long purchaseCreditNoteId);

    boolean existsByReversedTransaction_Id(Long transactionId);

    boolean existsByIdempotencyKey(String idempotencyKey);

    @Query(
            value = """
                    SELECT *
                    FROM supplier_credit_transactions
                    WHERE id = :transactionId
                    FOR UPDATE
                    """,
            nativeQuery = true
    )
    Optional<SupplierCreditTransaction> findByIdForUpdate(
            @Param("transactionId") Long transactionId
    );

    // ========================================
    // BATCH PURCHASE INVOICE CREDIT TOTALS
    // Applied credit minus reversed credit.
    // ========================================

    @Query("""
            SELECT
                t.purchaseInvoice.id,
                COALESCE(
                    SUM(
                        CASE
                            WHEN t.transactionType = :appliedType
                            THEN ABS(t.amount)

                            WHEN t.transactionType = :reversedType
                            THEN -ABS(t.amount)

                            ELSE 0
                        END
                    ),
                    0
                )
            FROM SupplierCreditTransaction t
            WHERE t.purchaseInvoice.id IN :invoiceIds
            AND t.transactionType IN :transactionTypes
            GROUP BY t.purchaseInvoice.id
            """)
    List<Object[]> getPurchaseInvoiceCreditTotals(
            @Param("invoiceIds") Collection<Long> invoiceIds,
            @Param("appliedType")
            SupplierCreditTransactionType appliedType,
            @Param("reversedType")
            SupplierCreditTransactionType reversedType,
            @Param("transactionTypes")
            List<SupplierCreditTransactionType> transactionTypes
    );
    @Query("""
        SELECT
            t.supplier.id,

            COALESCE(
                SUM(
                    CASE
                        WHEN t.transactionType = :issuedType
                        THEN ABS(t.amount)
                        ELSE 0
                    END
                ), 0
            ),

            COALESCE(
                SUM(
                    CASE
                        WHEN t.transactionType = :appliedType
                        THEN ABS(t.amount)

                        WHEN t.transactionType = :reversedType
                        THEN -ABS(t.amount)

                        ELSE 0
                    END
                ), 0
            ),

            COALESCE(
                SUM(
                    CASE
                        WHEN t.transactionType = :refundType
                        THEN ABS(t.amount)
                        ELSE 0
                    END
                ), 0
            ),

            COALESCE(SUM(t.amount), 0)

        FROM SupplierCreditTransaction t

        WHERE t.supplier.active = true

        GROUP BY t.supplier.id
        """)
    List<Object[]> getActiveSupplierCreditSummaries(
            @Param("issuedType")
            SupplierCreditTransactionType issuedType,

            @Param("appliedType")
            SupplierCreditTransactionType appliedType,

            @Param("reversedType")
            SupplierCreditTransactionType reversedType,

            @Param("refundType")
            SupplierCreditTransactionType refundType
    );

}