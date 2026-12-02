package com.inventory.management.service;

import com.inventory.management.dto.response.OutstandingResponse;
import com.inventory.management.dto.response.OutstandingSummaryResponse;

import com.inventory.management.entity.PurchaseInvoice;
import com.inventory.management.entity.SalesInvoice;

import com.inventory.management.enums.CustomerCreditTransactionType;
import com.inventory.management.enums.SupplierCreditTransactionType;

import com.inventory.management.repository.CustomerCreditTransactionRepository;
import com.inventory.management.repository.PaymentRepository;
import com.inventory.management.repository.PurchaseInvoiceRepository;
import com.inventory.management.repository.SalesInvoiceRepository;
import com.inventory.management.repository.SupplierCreditTransactionRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional(readOnly = true)
public class OutstandingService {

    private static final BigDecimal ZERO = BigDecimal.ZERO;

    private static final List<CustomerCreditTransactionType> CUSTOMER_APPLIED_TYPES =
            List.of(
                    CustomerCreditTransactionType.CREDIT_APPLIED,
                    CustomerCreditTransactionType.CREDIT_APPLICATION_REVERSED
            );

    private static final SupplierCreditTransactionType SUPPLIER_APPLIED =
            SupplierCreditTransactionType.CREDIT_APPLIED;

    private static final SupplierCreditTransactionType SUPPLIER_REVERSED =
            SupplierCreditTransactionType.CREDIT_APPLICATION_REVERSED;

    private static final List<SupplierCreditTransactionType> SUPPLIER_CREDIT_TYPES =
            List.of(
                    SUPPLIER_APPLIED,
                    SUPPLIER_REVERSED
            );

    private final SalesInvoiceRepository salesInvoiceRepository;
    private final PurchaseInvoiceRepository purchaseInvoiceRepository;
    private final PaymentRepository paymentRepository;
    private final CustomerCreditTransactionRepository customerCreditTransactionRepository;
    private final SupplierCreditTransactionRepository supplierCreditTransactionRepository;

    public OutstandingService(
            SalesInvoiceRepository salesInvoiceRepository,
            PurchaseInvoiceRepository purchaseInvoiceRepository,
            PaymentRepository paymentRepository,
            CustomerCreditTransactionRepository customerCreditTransactionRepository,
            SupplierCreditTransactionRepository supplierCreditTransactionRepository
    ) {
        this.salesInvoiceRepository = salesInvoiceRepository;
        this.purchaseInvoiceRepository = purchaseInvoiceRepository;
        this.paymentRepository = paymentRepository;
        this.customerCreditTransactionRepository =
                customerCreditTransactionRepository;
        this.supplierCreditTransactionRepository =
                supplierCreditTransactionRepository;
    }

    // ========================================
    // CUSTOMER OUTSTANDING
    // ========================================

    public List<OutstandingResponse> getCustomerOutstandings() {

        List<SalesInvoice> invoices =
                salesInvoiceRepository.findAll();

        if (invoices.isEmpty()) {
            return List.of();
        }

        List<Long> invoiceIds = invoices.stream()
                .map(SalesInvoice::getId)
                .toList();

        Map<Long, BigDecimal> paidAmounts =
                toAmountMap(
                        paymentRepository.getSalesInvoicePaymentTotals(
                                invoiceIds
                        )
                );

        Map<Long, BigDecimal> creditAmounts =
                toAmountMap(
                        customerCreditTransactionRepository
                                .getSalesInvoiceCreditTotals(
                                        invoiceIds,
                                        CUSTOMER_APPLIED_TYPES
                                )
                );

        return invoices.stream()
                .map(invoice -> mapSalesInvoice(
                        invoice,
                        paidAmounts.getOrDefault(invoice.getId(), ZERO),
                        creditAmounts.getOrDefault(invoice.getId(), ZERO)
                ))
                .filter(response ->
                        response.getOutstandingAmount().compareTo(ZERO) > 0
                )
                .sorted(Comparator.comparing(
                        OutstandingResponse::getInvoiceDate,
                        Comparator.nullsLast(Comparator.reverseOrder())
                ))
                .toList();
    }

    // ========================================
    // SUPPLIER OUTSTANDING
    // ========================================

    public List<OutstandingResponse> getSupplierOutstandings() {

        List<PurchaseInvoice> invoices =
                purchaseInvoiceRepository.findAll();

        if (invoices.isEmpty()) {
            return List.of();
        }

        List<Long> invoiceIds = invoices.stream()
                .map(PurchaseInvoice::getId)
                .toList();

        Map<Long, BigDecimal> paidAmounts =
                toAmountMap(
                        paymentRepository.getPurchaseInvoicePaymentTotals(
                                invoiceIds
                        )
                );

        Map<Long, BigDecimal> creditAmounts =
                toAmountMap(
                        supplierCreditTransactionRepository
                                .getPurchaseInvoiceCreditTotals(
                                        invoiceIds,
                                        SUPPLIER_APPLIED,
                                        SUPPLIER_REVERSED,
                                        SUPPLIER_CREDIT_TYPES
                                )
                );

        return invoices.stream()
                .map(invoice -> mapPurchaseInvoice(
                        invoice,
                        paidAmounts.getOrDefault(invoice.getId(), ZERO),
                        creditAmounts.getOrDefault(invoice.getId(), ZERO)
                ))
                .filter(response ->
                        response.getOutstandingAmount().compareTo(ZERO) > 0
                )
                .sorted(Comparator.comparing(
                        OutstandingResponse::getInvoiceDate,
                        Comparator.nullsLast(Comparator.reverseOrder())
                ))
                .toList();
    }

    // ========================================
    // OUTSTANDING SUMMARY
    // ========================================

    public OutstandingSummaryResponse getOutstandingSummary() {

        List<OutstandingResponse> customerOutstandings =
                getCustomerOutstandings();

        List<OutstandingResponse> supplierOutstandings =
                getSupplierOutstandings();

        BigDecimal customerOutstanding =
                customerOutstandings.stream()
                        .map(OutstandingResponse::getOutstandingAmount)
                        .reduce(ZERO, BigDecimal::add)
                        .setScale(2, RoundingMode.HALF_UP);

        BigDecimal supplierOutstanding =
                supplierOutstandings.stream()
                        .map(OutstandingResponse::getOutstandingAmount)
                        .reduce(ZERO, BigDecimal::add)
                        .setScale(2, RoundingMode.HALF_UP);

        OutstandingSummaryResponse response =
                new OutstandingSummaryResponse();

        response.setTotalCustomerOutstanding(customerOutstanding);
        response.setTotalSupplierOutstanding(supplierOutstanding);

        response.setUnpaidSalesInvoiceCount(
                customerOutstandings.size()
        );

        response.setUnpaidPurchaseInvoiceCount(
                supplierOutstandings.size()
        );

        response.setTotalOutstandingInvoices(
                customerOutstandings.size()
                        + supplierOutstandings.size()
        );

        return response;
    }

    // ========================================
    // MAP CUSTOMER INVOICE
    // ========================================

    private OutstandingResponse mapSalesInvoice(
            SalesInvoice invoice,
            BigDecimal paidAmount,
            BigDecimal appliedCredit
    ) {

        BigDecimal totalAmount =
                safeAmount(invoice.getTotalAmount());

        BigDecimal outstandingAmount =
                calculateOutstanding(
                        totalAmount,
                        paidAmount,
                        appliedCredit
                );

        OutstandingResponse response =
                new OutstandingResponse();

        response.setInvoiceId(invoice.getId());
        response.setInvoiceNumber(invoice.getInvoiceNumber());

        response.setInvoiceDate(
                invoice.getInvoiceDate() == null
                        ? null
                        : invoice.getInvoiceDate().toLocalDate()
        );

        response.setPartyCode(invoice.getCustomerCode());
        response.setPartyName(invoice.getCustomerName());

        response.setTotalAmount(totalAmount);
        response.setOutstandingAmount(outstandingAmount);

        return response;
    }

    // ========================================
    // MAP SUPPLIER INVOICE
    // ========================================

    private OutstandingResponse mapPurchaseInvoice(
            PurchaseInvoice invoice,
            BigDecimal paidAmount,
            BigDecimal appliedCredit
    ) {

        BigDecimal totalAmount =
                safeAmount(invoice.getTotalAmount());

        BigDecimal outstandingAmount =
                calculateOutstanding(
                        totalAmount,
                        paidAmount,
                        appliedCredit
                );

        OutstandingResponse response =
                new OutstandingResponse();

        response.setInvoiceId(invoice.getId());
        response.setInvoiceNumber(invoice.getInvoiceNumber());
        response.setInvoiceDate(invoice.getInvoiceDate());

        response.setPartyCode(invoice.getSupplierCode());
        response.setPartyName(invoice.getSupplierName());

        response.setTotalAmount(totalAmount);
        response.setOutstandingAmount(outstandingAmount);

        return response;
    }

    // ========================================
    // AGGREGATE RESULT CONVERSION
    // ========================================

    private Map<Long, BigDecimal> toAmountMap(
            List<Object[]> rows
    ) {

        Map<Long, BigDecimal> result = new HashMap<>();

        for (Object[] row : rows) {

            if (row == null || row.length < 2 || row[0] == null) {
                continue;
            }

            Long id = ((Number) row[0]).longValue();

            result.put(
                    id,
                    toBigDecimal(row[1])
            );
        }

        return result;
    }

    private BigDecimal toBigDecimal(Object value) {

        if (value == null) {
            return ZERO;
        }

        if (value instanceof BigDecimal decimal) {
            return decimal;
        }

        return new BigDecimal(value.toString());
    }

    // ========================================
    // CALCULATION
    // ========================================

    private BigDecimal calculateOutstanding(
            BigDecimal totalAmount,
            BigDecimal paidAmount,
            BigDecimal appliedCredit
    ) {

        return safeAmount(totalAmount)
                .subtract(safeAmount(paidAmount))
                .subtract(safeAmount(appliedCredit))
                .max(ZERO)
                .setScale(2, RoundingMode.HALF_UP);
    }

    private BigDecimal safeAmount(BigDecimal amount) {
        return amount == null ? ZERO : amount;
    }
}