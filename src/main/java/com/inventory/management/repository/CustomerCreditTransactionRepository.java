package com.inventory.management.repository;

import com.inventory.management.entity.CustomerCreditTransaction;
import com.inventory.management.enums.CustomerCreditTransactionType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;

public interface CustomerCreditTransactionRepository
        extends JpaRepository<CustomerCreditTransaction, Long> {

    List<CustomerCreditTransaction>
    findByCustomerIdOrderByCreatedAtDesc(Long customerId);

    CustomerCreditTransaction findByReferenceNumberAndTransactionType(
            String referenceNumber,
            CustomerCreditTransactionType transactionType
    );

    boolean existsBySalesCreditNoteId(Long salesCreditNoteId);

    boolean existsByReversedTransaction_Id(Long transactionId);

    boolean existsByIdempotencyKey(String idempotencyKey);

    @Query("""
            SELECT COALESCE(SUM(ABS(t.amount)), 0)
            FROM CustomerCreditTransaction t
            WHERE t.salesInvoice.id = :invoiceId
            AND t.transactionType = :transactionType
            """)
    BigDecimal getTotalAppliedCreditForSalesInvoice(
            @Param("invoiceId") Long invoiceId,
            @Param("transactionType")
            CustomerCreditTransactionType transactionType
    );

    @Query("""
            SELECT CASE
                WHEN COALESCE(SUM(t.amount), 0) < 0
                THEN -COALESCE(SUM(t.amount), 0)
                ELSE 0
            END
            FROM CustomerCreditTransaction t
            WHERE t.salesInvoice.id = :invoiceId
            AND t.transactionType IN :transactionTypes
            """)
    BigDecimal getNetAppliedCreditForSalesInvoice(
            @Param("invoiceId") Long invoiceId,
            @Param("transactionTypes")
            List<CustomerCreditTransactionType> transactionTypes
    );

    // ========================================
    // BATCH CREDIT TOTALS
    // ========================================

    @Query("""
            SELECT
                t.salesInvoice.id,
                CASE
                    WHEN COALESCE(SUM(t.amount), 0) < 0
                    THEN -COALESCE(SUM(t.amount), 0)
                    ELSE 0
                END
            FROM CustomerCreditTransaction t
            WHERE t.salesInvoice.id IN :invoiceIds
            AND t.transactionType IN :transactionTypes
            GROUP BY t.salesInvoice.id
            """)
    List<Object[]> getSalesInvoiceCreditTotals(
            @Param("invoiceIds") Collection<Long> invoiceIds,
            @Param("transactionTypes")
            List<CustomerCreditTransactionType> transactionTypes
    );

    @Query("""
        SELECT
            t.customer.id,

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

        FROM CustomerCreditTransaction t

        WHERE t.customer.active = true

        GROUP BY t.customer.id
        """)
    List<Object[]> getActiveCustomerCreditSummaries(
            @Param("issuedType")
            CustomerCreditTransactionType issuedType,

            @Param("appliedType")
            CustomerCreditTransactionType appliedType,

            @Param("reversedType")
            CustomerCreditTransactionType reversedType,

            @Param("refundType")
            CustomerCreditTransactionType refundType
    );
}