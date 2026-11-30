
package com.inventory.management.controller;

import com.inventory.management.dto.request.PaymentRequest;
import com.inventory.management.dto.response.PaymentResponse;
import com.inventory.management.enums.PaymentType;
import com.inventory.management.service.PaymentService;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    private final PaymentService paymentService;

    public PaymentController(PaymentService paymentService) {
        this.paymentService = paymentService;
    }

    @PostMapping("/sales-invoice/{invoiceId}")
    public ResponseEntity<PaymentResponse> recordCustomerPayment(
            @PathVariable Long invoiceId,
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @Valid @RequestBody PaymentRequest request
    ) {
        PaymentResponse response =
                paymentService.recordCustomerPayment(
                        invoiceId,
                        request,
                        idempotencyKey
                );

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(response);
    }

    @PostMapping("/purchase-invoice/{invoiceId}")
    public ResponseEntity<PaymentResponse> recordSupplierPayment(
            @PathVariable Long invoiceId,
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @Valid @RequestBody PaymentRequest request
    ) {
        PaymentResponse response =
                paymentService.recordSupplierPayment(
                        invoiceId,
                        request,
                        idempotencyKey
                );

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(response);
    }

    @GetMapping
    public ResponseEntity<List<PaymentResponse>> getAllPayments(
            Authentication authentication
    ) {
        List<PaymentResponse> payments =
                paymentService.getAllPayments();

        if (hasRole(authentication, "ROLE_ADMIN")) {
            return ResponseEntity.ok(payments);
        }

        PaymentType allowedType = getAllowedPaymentType(authentication);

        List<PaymentResponse> filtered = payments.stream()
                .filter(payment ->
                        payment.getPaymentType() == allowedType
                )
                .toList();

        return ResponseEntity.ok(filtered);
    }

    @GetMapping("/{paymentId}")
    public ResponseEntity<PaymentResponse> getPaymentById(
            @PathVariable Long paymentId,
            Authentication authentication
    ) {
        PaymentResponse payment =
                paymentService.getPaymentById(paymentId);

        if (hasRole(authentication, "ROLE_ADMIN")) {
            return ResponseEntity.ok(payment);
        }

        PaymentType allowedType = getAllowedPaymentType(authentication);

        if (payment.getPaymentType() != allowedType) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "You do not have permission to view this payment."
            );
        }

        return ResponseEntity.ok(payment);
    }

    @GetMapping("/sales-invoice/{invoiceId}")
    public ResponseEntity<List<PaymentResponse>> getPaymentBySalesInvoice(
            @PathVariable Long invoiceId
    ) {
        return ResponseEntity.ok(
                paymentService.getPaymentBySalesInvoice(invoiceId)
        );
    }

    @GetMapping("/purchase-invoice/{invoiceId}")
    public ResponseEntity<List<PaymentResponse>> getPaymentByPurchaseInvoice(
            @PathVariable Long invoiceId
    ) {
        return ResponseEntity.ok(
                paymentService.getPaymentByPurchaseInvoice(invoiceId)
        );
    }

    private boolean hasRole(
            Authentication authentication,
            String role
    ) {
        return authentication != null &&
                authentication.getAuthorities()
                        .stream()
                        .map(GrantedAuthority::getAuthority)
                        .anyMatch(role::equals);
    }

    private PaymentType getAllowedPaymentType(
            Authentication authentication
    ) {
        if (hasRole(authentication, "ROLE_SALES_STAFF")) {
            return PaymentType.CUSTOMER_RECEIPT;
        }

        if (hasRole(authentication, "ROLE_PURCHASE_STAFF")) {
            return PaymentType.SUPPLIER_PAYMENT;
        }

        throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "You do not have permission to view payments."
        );
    }
}
