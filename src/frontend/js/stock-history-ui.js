
"use strict";

(() => {

    /* ========================================
       HISTORY ACTION STYLES
    ======================================== */

    if (!document.getElementById("stock-history-ui-styles")) {

        const style = document.createElement("style");

        style.id = "stock-history-ui-styles";

        style.textContent = `

            .history-balance-cell {
                display: flex !important;
                flex-direction: column;
                align-items: flex-start;
                justify-content: center;
                gap: 9px;
                min-width: 145px;
            }

            .history-balance-cell strong {
                display: flex;
                flex-direction: column;
                gap: 3px;
                color: #28445f !important;
                font-size: 13px !important;
                font-weight: 750 !important;
            }

            .history-balance-label {
                color: #94a3b8;
                font-size: 9px;
                font-weight: 600;
                text-transform: uppercase;
                letter-spacing: .05em;
            }

            .history-action-wrapper {
                display: flex;
                align-items: center;
                min-height: 29px;
            }

            .history-cancel-button {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 7px;

                min-height: 32px;
                padding: 0 12px;

                border: 1px solid #fecaca;
                border-radius: 7px;

                color: #b42318;
                background: #fff5f5;

                font-family: inherit;
                font-size: 10px;
                font-weight: 750;
                letter-spacing: .01em;

                cursor: pointer;

                box-shadow: 0 1px 2px rgba(127, 29, 29, .04);

                transition:
                    background .18s ease,
                    border-color .18s ease,
                    box-shadow .18s ease,
                    transform .18s ease;
            }

            .history-cancel-button:hover {
                border-color: #f87171;
                background: #fee2e2;
                box-shadow: 0 3px 9px rgba(185, 28, 28, .10);
                transform: translateY(-1px);
            }

            .history-cancel-button:active {
                transform: translateY(0);
            }

            .history-cancel-button:focus-visible {
                outline: 3px solid rgba(239, 68, 68, .20);
                outline-offset: 2px;
            }

            .history-cancel-button:disabled {
                opacity: .55;
                cursor: not-allowed;
                transform: none;
                box-shadow: none;
            }

            .history-cancel-icon {
                font-size: 15px;
                line-height: 1;
            }

            .history-action-note {
                display: inline-flex;
                align-items: center;
                gap: 5px;

                min-height: 25px;
                padding: 4px 8px;

                border: 1px solid #e5eaf0;
                border-radius: 6px;

                color: #77879a;
                background: #f8fafc;

                font-size: 9px;
                font-weight: 700;
                white-space: nowrap;
            }

            .history-action-note::before {
                content: "";
                width: 5px;
                height: 5px;
                border-radius: 50%;
                background: #94a3b8;
            }

            .history-action-note.is-managed {
                color: #526f91;
                border-color: #dbeafe;
                background: #eff6ff;
            }

            .history-action-note.is-managed::before {
                background: #60a5fa;
            }

            .history-action-note.is-reversal {
                color: #7956a6;
                border-color: #e9d5ff;
                background: #faf5ff;
            }

            .history-action-note.is-reversal::before {
                background: #a78bfa;
            }

            .history-action-note.is-cancelled {
                color: #b42318;
                border-color: #fecaca;
                background: #fff1f2;
            }

            .history-action-note.is-cancelled::before {
                background: #ef4444;
            }

            .history-row-cancelled {
                background: #fffafa !important;
            }

            .history-row-cancelled td {
                color: #94a3b8;
            }

            @media (min-width: 640px) {

                .history-balance-cell {
                    min-width: 165px;
                }

                .history-balance-cell strong {
                    font-size: 14px !important;
                }
            }

            @media (max-width: 600px) {

                .history-balance-cell {
                    min-width: 135px;
                    gap: 7px;
                }

                .history-cancel-button {
                    min-height: 31px;
                    padding: 0 10px;
                    font-size: 9px;
                }
            }
        `;

        document.head.appendChild(style);
    }


    /* ========================================
       MOVEMENT ACTION INFORMATION
    ======================================== */

    function getMovementAction(movement) {

        const type = String(
            movement.movementType || ""
        ).toUpperCase();

        const reference = String(
            movement.referenceNumber || ""
        ).trim();

        if (movement.cancelled === true) {

            return {
                html: `
                    <span class="history-action-note is-cancelled"
                          title="This adjustment has already been reversed.">
                        Cancelled
                    </span>
                `
            };
        }


        if (movement.canCancel === true) {

            return {
                html: `
                    <button
                        type="button"
                        class="history-cancel-button"
                        data-cancel-movement-id="${Number(movement.id)}"
                        aria-label="Reverse stock adjustment ${Number(movement.id)}"
                        title="Reverse this manual stock adjustment">

                        <span class="history-cancel-icon"
                              aria-hidden="true">↶</span>

                        Reverse Adjustment

                    </button>
                `
            };
        }


        let label = "Not reversible";
        let description = "This stock movement cannot be reversed from Stock History.";
        let className = "";


        switch (type) {

            case "OPENING_STOCK":

                label = "Opening Balance";
                description = "Opening stock is a protected initial inventory record.";
                className = "is-managed";

                break;


            case "PURCHASE":

                label = "Manage in Purchases";
                description = "Cancel or manage this movement from the Purchases module.";
                className = "is-managed";

                break;


            case "SALE":

                label = "Manage in Sales";
                description = "Cancel or manage this movement from the Sales Orders module.";
                className = "is-managed";

                break;


            case "SALES_RETURN":

                label = "Manage in Sales Returns";
                description = "Manage this movement from the Sales Returns module.";
                className = "is-managed";

                break;


            case "PURCHASE_RETURN":

                label = "Manage in Purchase Returns";
                description = "Manage this movement from the Purchase Returns module.";
                className = "is-managed";

                break;


            case "ADJUSTMENT_IN":
            case "ADJUSTMENT_OUT":

                if (reference.startsWith("CANCEL-")) {

                    label = "System Reversal";
                    description = "This is an automatically generated reversal entry and cannot be reversed again.";
                    className = "is-reversal";

                } else if (reference) {

                    label = "Linked Movement";
                    description = "This adjustment has a reference number and is linked to another operation.";
                    className = "is-managed";

                } else {

                    label = "Unavailable";
                    description = "The backend did not mark this adjustment as reversible. Check the movement record and backend response.";
                }

                break;


            default:

                label = "System Record";
                description = "This movement is not eligible for cancellation from Stock History.";
        }


        return {
            html: `
                <span
                    class="history-action-note ${className}"
                    title="${escapeHTML(description)}">
                    ${escapeHTML(label)}
                </span>
            `
        };
    }


    /* ========================================
       REPLACE HISTORY RENDERER
    ======================================== */

    window.renderHistoryTable = function(movements) {

        const lastHeader = document.querySelector(
            ".history-table thead th:last-child"
        );

        if (lastHeader) {
            lastHeader.textContent = "BALANCE / ACTION";
        }


        if (!Array.isArray(movements) || movements.length === 0) {

            stockElements.historyTableBody.innerHTML = `
                <tr>
                    <td colspan="5" class="table-empty">
                        No stock movement records found.
                    </td>
                </tr>
            `;

            return;
        }


        stockElements.historyTableBody.innerHTML =
            movements.map(movement => {

                const quantityChange = Number(
                    movement.quantityChange || 0
                );

                const isIncoming = quantityChange > 0;

                const movementClass = isIncoming
                    ? "in"
                    : "out";

                const movementLabel = String(
                    movement.movementType || ""
                ).replaceAll("_", " ");

                const quantityText = isIncoming
                    ? `+${formatNumber(quantityChange)}`
                    : formatNumber(quantityChange);

                const isCancelled =
                    movement.cancelled === true;

                const movementId = Number(movement.id);

                const action = getMovementAction(movement);

                return `
                    <tr class="${isCancelled ? "history-row-cancelled" : ""}">

                        <td>
                            ${formatDate(movement.createdAt)}
                        </td>

                        <td>
                            <span class="movement-type ${movementClass}">
                                ${escapeHTML(movementLabel)}
                            </span>
                        </td>

                        <td>
                            ${escapeHTML(
                    movement.referenceNumber || "-"
                )}
                        </td>

                        <td class="movement-quantity ${movementClass}">
                            ${quantityText}
                        </td>

                        <td>
                            <div class="history-balance-cell">

                                <strong>
                                    <span class="history-balance-label">
                                        Stock Balance
                                    </span>

                                    ${formatNumber(
                    movement.quantityAfter
                )}
                                </strong>

                                <div class="history-action-wrapper">
                                    ${action.html}
                                </div>

                            </div>
                        </td>

                    </tr>
                `;

            }).join("");
    };


    console.info(
        "SmartStock History UI initialized."
    );

})();
