# Requirements Document

## Introduction

This feature extends ProjectOrders to include status management, printing capabilities, and commission tracking similar to the existing SubOrder system. Currently, ProjectOrders are created from accepted supplier offers but lack trader-facing status updates, delivery tracking, and commission calculation. This feature will enable traders to manage project order lifecycle and automatically accrue commissions upon delivery.

## Glossary

- **ProjectOrder**: An order created from an accepted supplier offer for a project (RFQ). Unlike regular orders, ProjectOrders do not have SubOrders and are fulfilled entirely by a single assigned trader.
- **Trader**: A supplier/vendor who fulfills orders and project orders.
- **Commission**: Platform margin calculated as the difference between selling price and supplier price.
- **CommissionRecord**: Database record tracking commission obligations for delivered orders.
- **CommissionLedgerEntry**: Accounting entry tracking commission balance changes.
- **DeliveryNote**: Physical delivery documentation generated for shipped orders.
- **TraderProfile**: User profile for traders containing commission balance and settings.

## Requirements

### Requirement 1: Project Order Status Management

**User Story:** As a trader, I want to update project order status through the UI, so that I can track order fulfillment progress and communicate delivery status to the platform.

#### Acceptance Criteria

1. WHEN a trader views a project order with status CONFIRMED, THE System SHALL display an option to change status to SHIPPED
2. WHEN a trader views a project order with status SHIPPED, THE System SHALL display options to change status to DELIVERED or report delivery failure
3. WHEN a trader changes project order status to SHIPPED, THE System SHALL record the timestamp in shippedAt field
4. WHEN a trader changes project order status to DELIVERED, THE System SHALL record the timestamp in deliveredAt field and trigger commission calculation
5. WHEN a trader reports delivery failure, THE System SHALL change status to DELIVERY_FAILED and record the failure reason
6. WHEN a trader cancels a project order, THE System SHALL change status to CANCELLED and record the cancellation reason
7. THE System SHALL validate status transitions to prevent invalid state changes (e.g., DELIVERED cannot transition to SHIPPED)

### Requirement 2: Project Order Printing

**User Story:** As a trader, I want to print project order details and delivery notes, so that I can have physical documentation for order fulfillment and delivery.

#### Acceptance Criteria

1. WHEN a trader clicks "Print Order Details" button, THE System SHALL generate an HTML invoice with project order information and open it in a new window for printing
2. WHEN a trader clicks "Print Delivery Note" button for a SHIPPED or DELIVERED project order, THE System SHALL generate a delivery note HTML document and open it for printing
3. THE Order Details document SHALL include: order number, customer information, trader information, item list with quantities and prices, total amount, and order status
4. THE Delivery Note document SHALL include: delivery note number, customer information, delivery address, item list with quantities (no prices), delivery date, and signature section
5. WHEN a trader attempts to print delivery note for a project order that is not SHIPPED or DELIVERED, THE System SHALL disable the print button

### Requirement 3: Commission Calculation for Project Orders

**User Story:** As a platform administrator, I want commissions to be automatically calculated when project orders are delivered, so that trader obligations are accurately tracked.

#### Acceptance Criteria

1. WHEN a project order status changes to DELIVERED, THE System SHALL calculate commission as (total - internalPrice) where internalPrice is the sum of supplier prices
2. WHEN commission is calculated, THE System SHALL create a CommissionRecord with status ACCRUED, linking to the project order
3. WHEN a CommissionRecord is created, THE System SHALL update the trader's commissionBalance by adding the commission amount
4. WHEN a CommissionRecord is created, THE System SHALL create a CommissionLedgerEntry with entryType ACCRUED, recording the balance change
5. THE System SHALL ensure commission is only accrued once per project order (idempotent operation)
6. WHEN commission calculation fails, THE System SHALL log the error and allow manual retry without changing project order status

### Requirement 4: Project Order Commission Ledger

**User Story:** As a trader, I want to see commission records for my delivered project orders, so that I can track my financial obligations to the platform.

#### Acceptance Criteria

1. WHEN a trader views their commission balance page, THE System SHALL display commission records from both SubOrders and ProjectOrders
2. WHEN displaying commission records, THE System SHALL show: order number, order type (SubOrder/ProjectOrder), delivery date, commission amount, and status
3. WHEN a trader views project order details, THE System SHALL display the commission amount if the order is DELIVERED
4. THE System SHALL calculate total commission balance as the sum of all ACCRUED commission records across SubOrders and ProjectOrders

### Requirement 5: Project Order UI Integration

**User Story:** As a trader, I want a project order details page similar to the SubOrder details page, so that I can manage project orders with a familiar interface.

#### Acceptance Criteria

1. WHEN a trader navigates to a project order details page, THE System SHALL display: order header with status badge, progress stepper, action buttons, financial summary, customer information, and item list
2. THE Financial Summary SHALL display: supplier price (amount paid to trader), platform commission, shipping cost (if applicable), and total order amount
3. THE Action Bar SHALL include: "Print Order Details" button, "Print Delivery Note" button, "Update Status" button (context-sensitive), and "Report Delivery Failure" button (when status is SHIPPED)
4. WHEN a trader clicks "Update Status", THE System SHALL show a confirmation dialog before applying the status change
5. WHEN a trader clicks "Report Delivery Failure", THE System SHALL show a dialog to select failure reason and add notes

### Requirement 6: Backend API Endpoints

**User Story:** As a developer, I want RESTful API endpoints for project order management, so that the frontend can interact with project order status and commission features.

#### Acceptance Criteria

1. THE System SHALL provide GET /api/trader/project-orders/:id endpoint to fetch project order details with items, customer info, and commission data
2. THE System SHALL provide PATCH /api/trader/project-orders/:id/status endpoint to update project order status with validation
3. THE System SHALL provide POST /api/trader/project-orders/:id/delivery-failure endpoint to report delivery failures
4. THE System SHALL provide GET /api/trader/project-orders/:id/invoice-html endpoint to generate printable order details
5. THE System SHALL provide GET /api/trader/project-orders/:id/delivery-note-html endpoint to generate printable delivery note
6. THE System SHALL provide POST /api/trader/project-orders/:id/delivery-note endpoint to create delivery note record
7. THE System SHALL validate trader authorization - traders can only access their own assigned project orders

### Requirement 7: Database Schema Updates

**User Story:** As a developer, I want the ProjectOrder model to include status tracking and commission fields, so that project orders have the same capabilities as SubOrders.

#### Acceptance Criteria

1. THE ProjectOrder model SHALL include fields: shippedAt (DateTime?), deliveredAt (DateTime?), deliveryFailedAt (DateTime?), deliveryFailureReason (Json?), cancellationReason (String?)
2. THE ProjectOrder model SHALL include commission fields: commissionRate (Float?), commissionAmount (Float?), commissionAccrued (Boolean default false)
3. THE CommissionRecord model SHALL support linking to ProjectOrders via projectOrderId field (String?)
4. THE System SHALL create a database migration to add new fields to ProjectOrder table
5. THE System SHALL ensure backward compatibility - existing ProjectOrders without new fields should function normally

### Requirement 8: Commission Service Integration

**User Story:** As a developer, I want the CommissionService to handle both SubOrders and ProjectOrders, so that commission logic is centralized and consistent.

#### Acceptance Criteria

1. THE CommissionService SHALL provide accrueProjectOrderCommission(projectOrderId) method
2. WHEN accrueProjectOrderCommission is called, THE System SHALL calculate commission from ProjectOrder pricing fields
3. WHEN creating CommissionRecord for ProjectOrder, THE System SHALL set projectOrderId field and leave subOrderId as null
4. THE CommissionService SHALL use the same ledger entry logic for both SubOrders and ProjectOrders
5. THE System SHALL ensure commission calculation is idempotent - calling accrueProjectOrderCommission multiple times should not create duplicate records

### Requirement 9: Status Transition Validation

**User Story:** As a platform administrator, I want project order status transitions to be validated, so that invalid state changes are prevented.

#### Acceptance Criteria

1. THE System SHALL allow status transition from CONFIRMED to SHIPPED
2. THE System SHALL allow status transition from SHIPPED to DELIVERED
3. THE System SHALL allow status transition from SHIPPED to DELIVERY_FAILED
4. THE System SHALL allow status transition from any status to CANCELLED (admin override)
5. THE System SHALL reject status transition from DELIVERED to any other status
6. THE System SHALL reject status transition from CANCELLED to any other status
7. WHEN an invalid status transition is attempted, THE System SHALL return a 400 error with descriptive message

### Requirement 10: Delivery Note Generation

**User Story:** As a trader, I want delivery notes to be automatically generated for project orders, so that I have proper documentation for deliveries.

#### Acceptance Criteria

1. WHEN a project order status changes to SHIPPED, THE System SHALL automatically create a DeliveryNote record
2. THE DeliveryNote SHALL include: unique delivery note number (format: DN-YYYY-NNNNNN), project order reference, customer details, item list, and delivery timestamp
3. THE DeliveryNote SHALL NOT include pricing information (only item names and quantities)
4. WHEN a project order is DELIVERED, THE System SHALL link the CommissionRecord to the DeliveryNote
5. THE System SHALL generate delivery note HTML from the DeliveryNote record for printing
