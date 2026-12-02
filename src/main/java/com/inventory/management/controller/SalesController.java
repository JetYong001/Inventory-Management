
package com.inventory.management.controller;

import com.inventory.management.dto.request.SalesRequest;
import com.inventory.management.dto.response.SalesResponse;
import com.inventory.management.service.SalesListQueryService;
import com.inventory.management.service.SalesService;

import jakarta.validation.Valid;

import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/sales")
@CrossOrigin(origins = "*")
public class SalesController {

    private final SalesService salesService;
    private final SalesListQueryService salesListQueryService;

    public SalesController(
            SalesService salesService,
            SalesListQueryService salesListQueryService
    ) {
        this.salesService = salesService;
        this.salesListQueryService = salesListQueryService;
    }

    // PAGINATED SALES LIST
    @GetMapping("/page")
    public ResponseEntity<Page<SalesResponse>> getSalesPage(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "") String keyword,
            @RequestParam(defaultValue = "ALL") String status
    ) {
        return ResponseEntity.ok(
                salesListQueryService.getPage(
                        page,
                        size,
                        keyword,
                        status
                )
        );
    }

    // SALES SUMMARY
    @GetMapping("/summary")
    public ResponseEntity<Map<String, Object>> getSalesSummary() {
        return ResponseEntity.ok(
                salesListQueryService.getSummary()
        );
    }

    // EXISTING FULL LIST
    // Kept for other modules that still use the original endpoint.
    @GetMapping
    public ResponseEntity<?> getAllSales() {
        return ResponseEntity.ok(
                salesService.getAllSales()
        );
    }

    // GET SALES BY ID
    @GetMapping("/{id}")
    public ResponseEntity<SalesResponse> getSalesById(
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(
                salesService.getSalesById(id)
        );
    }

    // CREATE
    @PostMapping
    public ResponseEntity<SalesResponse> createSales(
            @Valid @RequestBody SalesRequest request
    ) {
        SalesResponse response =
                salesService.createSales(request);

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(response);
    }

    // COMPLETE
    @PatchMapping("/{id}/complete")
    public ResponseEntity<SalesResponse> completeSales(
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(
                salesService.completeSales(id)
        );
    }

    // CANCEL
    @PatchMapping("/{id}/cancel")
    public ResponseEntity<SalesResponse> cancelSales(
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(
                salesService.cancelSales(id)
        );
    }

    // UPDATE
    @PutMapping("/{id}")
    public ResponseEntity<SalesResponse> updateSales(
            @PathVariable Long id,
            @Valid @RequestBody SalesRequest request
    ) {
        return ResponseEntity.ok(
                salesService.updateSales(id, request)
        );
    }
}
