
package com.inventory.management.controller;

import com.inventory.management.dto.request.PurchaseRequest;
import com.inventory.management.dto.response.PurchaseResponse;
import com.inventory.management.service.PurchaseListQueryService;
import com.inventory.management.service.PurchaseService;

import jakarta.validation.Valid;

import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/purchases")
@CrossOrigin(origins = "*")
public class PurchaseController {

    private final PurchaseService purchaseService;
    private final PurchaseListQueryService purchaseListQueryService;

    public PurchaseController(
            PurchaseService purchaseService,
            PurchaseListQueryService purchaseListQueryService
    ) {
        this.purchaseService = purchaseService;
        this.purchaseListQueryService = purchaseListQueryService;
    }

    // PAGINATED PURCHASE LIST
    @GetMapping("/page")
    public ResponseEntity<Page<PurchaseResponse>> getPurchasePage(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "") String keyword,
            @RequestParam(defaultValue = "ALL") String status
    ) {
        return ResponseEntity.ok(
                purchaseListQueryService.getPage(
                        page,
                        size,
                        keyword,
                        status
                )
        );
    }

    // PURCHASE SUMMARY
    @GetMapping("/summary")
    public ResponseEntity<Map<String, Object>> getPurchaseSummary() {
        return ResponseEntity.ok(
                purchaseListQueryService.getSummary()
        );
    }

    // EXISTING FULL LIST
    // Kept for other modules that still use the original endpoint.
    @GetMapping
    public ResponseEntity<?> getAllPurchases() {
        return ResponseEntity.ok(
                purchaseService.getAllPurchases()
        );
    }

    // GET PURCHASE BY ID
    @GetMapping("/{id}")
    public ResponseEntity<PurchaseResponse> getPurchaseById(
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(
                purchaseService.getPurchaseById(id)
        );
    }

    // CREATE
    @PostMapping
    public ResponseEntity<PurchaseResponse> createPurchase(
            @Valid @RequestBody PurchaseRequest request
    ) {
        PurchaseResponse response =
                purchaseService.createPurchase(request);

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(response);
    }

    // CANCEL
    @PatchMapping("/{id}/cancel")
    public ResponseEntity<PurchaseResponse> cancelPurchase(
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(
                purchaseService.cancelPurchase(id)
        );
    }

    // UPDATE
    @PutMapping("/{id}")
    public ResponseEntity<PurchaseResponse> updatePurchase(
            @PathVariable Long id,
            @Valid @RequestBody PurchaseRequest request
    ) {
        return ResponseEntity.ok(
                purchaseService.updatePurchase(id, request)
        );
    }
}
