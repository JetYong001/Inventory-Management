package com.inventory.management.controller;

import com.inventory.management.dto.request.ReportConfigurationRequest;
import com.inventory.management.dto.response.ReportConfigurationResponse;
import com.inventory.management.service.ReportConfigurationService;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/report-configurations")
@CrossOrigin(origins = "*")
public class ReportConfigurationController {

    private final ReportConfigurationService service;

    public ReportConfigurationController(
            ReportConfigurationService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<ReportConfigurationResponse> createConfiguration(
            @Valid @RequestBody ReportConfigurationRequest request) {

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(service.createConfiguration(request));
    }

    @GetMapping
    public ResponseEntity<List<ReportConfigurationResponse>>
    getAllConfigurations() {

        return ResponseEntity.ok(
                service.getAllConfigurations());
    }

    @GetMapping("/{configurationId}")
    public ResponseEntity<ReportConfigurationResponse>
    getConfigurationById(
            @PathVariable String configurationId) {

        return ResponseEntity.ok(
                service.getConfigurationById(configurationId));
    }

    @PutMapping("/{configurationId}")
    public ResponseEntity<ReportConfigurationResponse>
    updateConfiguration(
            @PathVariable String configurationId,
            @Valid @RequestBody ReportConfigurationRequest request) {

        return ResponseEntity.ok(
                service.updateConfiguration(
                        configurationId,
                        request));
    }

    @DeleteMapping("/{configurationId}")
    public ResponseEntity<Void> deleteConfiguration(
            @PathVariable String configurationId) {

        service.deleteConfiguration(configurationId);

        return ResponseEntity.noContent().build();
    }

    @PutMapping("/auto-save")
    public ResponseEntity<ReportConfigurationResponse>
    autoSaveConfiguration(
            @Valid @RequestBody ReportConfigurationRequest request) {

        return ResponseEntity.ok(
                service.autoSaveConfiguration(request));
    }
}