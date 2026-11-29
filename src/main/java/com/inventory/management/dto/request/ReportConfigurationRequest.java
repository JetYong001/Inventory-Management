package com.inventory.management.dto.request;

import com.inventory.management.enums.ChartType;
import com.inventory.management.enums.DateRangeType;
import com.inventory.management.enums.ReportType;
import com.inventory.management.enums.SortDirection;

import jakarta.validation.constraints.*;

import java.time.LocalDate;

public class ReportConfigurationRequest {

    @NotBlank
    @Size(max = 100)
    private String reportName;

    @NotNull
    private ReportType reportType;

    @NotNull
    private DateRangeType dateRangeType;

    private LocalDate startDate;

    private LocalDate endDate;

    private String filterOptions;

    private String groupBy;

    private String sortBy;

    private SortDirection sortDirection;

    private ChartType chartType;

    @Min(1)
    private Integer topN;

    public String getReportName() {
        return reportName;
    }

    public void setReportName(String reportName) {
        this.reportName = reportName;
    }

    public ReportType getReportType() {
        return reportType;
    }

    public void setReportType(ReportType reportType) {
        this.reportType = reportType;
    }

    public DateRangeType getDateRangeType() {
        return dateRangeType;
    }

    public void setDateRangeType(DateRangeType dateRangeType) {
        this.dateRangeType = dateRangeType;
    }

    public LocalDate getStartDate() {
        return startDate;
    }

    public void setStartDate(LocalDate startDate) {
        this.startDate = startDate;
    }

    public LocalDate getEndDate() {
        return endDate;
    }

    public void setEndDate(LocalDate endDate) {
        this.endDate = endDate;
    }

    public String getFilterOptions() {
        return filterOptions;
    }

    public void setFilterOptions(String filterOptions) {
        this.filterOptions = filterOptions;
    }

    public String getGroupBy() {
        return groupBy;
    }

    public void setGroupBy(String groupBy) {
        this.groupBy = groupBy;
    }

    public String getSortBy() {
        return sortBy;
    }

    public void setSortBy(String sortBy) {
        this.sortBy = sortBy;
    }

    public SortDirection getSortDirection() {
        return sortDirection;
    }

    public void setSortDirection(SortDirection sortDirection) {
        this.sortDirection = sortDirection;
    }

    public ChartType getChartType() {
        return chartType;
    }

    public void setChartType(ChartType chartType) {
        this.chartType = chartType;
    }

    public Integer getTopN() {
        return topN;
    }

    public void setTopN(Integer topN) {
        this.topN = topN;
    }
}