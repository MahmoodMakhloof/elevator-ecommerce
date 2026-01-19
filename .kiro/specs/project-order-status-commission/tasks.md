# Implementation Plan: Project Order Status Management and Commission System

## Overview

This implementation plan breaks down the feature into discrete coding tasks that build incrementally. The approach mirrors the existing SubOrder implementation patterns while adapting them for ProjectOrders. Tasks are organized to deliver core functionality first, with testing integrated throughout.

## Tasks

- [-] 1. Database Schema Updates
  - Create Prisma migration to add new fields to ProjectOrder model
  - Add fields: shippedAt, deliveredAt, deliveryFailedAt, deliveryFailureReason, cancellationReason, commissionRate, commissionAmount, commissionAccrued
  - Update CommissionRecord model to add projectOrderId field (nullable)
  - Update DeliveryNote model to add projectOrderId field (nullable)
  - Run migration and verify schema changes
  - _Requirements: 7.1, 7.2, 7.3_

- [ ] 2. Backend: Status Transition Validation
  - [~] 2.1 Implement status transition validation logic
    - Create VALID_STATUS_TRANSITIONS constant mapping current status to allowed next statuses
    - Implement validateStatusTransition() method in ProjectOrdersService
    - Add validation for terminal states (DELIVERED, CANCELLED)
    - _Requirements: 1.7, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6_
  
  - [~] 2.2 Write property test for status transition validation
    - **Property 1: Status Transition Validation**
    - **Validates: Requirements 1.7, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7**
    - Generate random project orders with all possible status combinations
    - Test that valid transitions succeed and invalid transitions fail with 400 error
  
  - [~] 2.3 Write unit tests for specific transitions
    - Test CONFIRMED → SHIPPED (valid)
    - Test DELIVERED → SHIPPED (invalid)
    - Test any status → CANCELLED (valid)
    - Test error message format
    - _Requirements: 9.7_

- [ ] 3. Backend: Project Order Status Management Service
  - [~] 3.1 Implement updateStatus() method
    - Add authorization check (trader can only update their own orders)
    - Validate status transition using validateStatusTransition()
    - Update status field and corresponding timestamp (shippedAt, deliveredAt, deliveryFailedAt)
    - Trigger commission accrual if status changes to DELIVERED
    - Create DeliveryNote if status changes to SHIPPED
    - Return updated project order
    - _Requirements: 1.1, 1.2, 1.3, 1.4_
  
  - [~] 3.2 Implement reportDeliveryFailure() method
    - Validate project order status is SHIPPED
    - Update status to DELIVERY_FAILED
    - Set deliveryFailedAt timestamp
    - Store failure reason in deliveryFailureReason (JSON)
    - _Requirements: 1.5_
  
  - [~] 3.3 Implement cancelProjectOrder() method
    - Update status to CANCELLED
    - Store cancellation reason in cancellationReason
    - _Requirements: 1.6_
  
  - [~] 3.4 Write property tests for status management
    - **Property 2: Status Change Timestamp Recording**
    - **Validates: Requirements 1.3, 1.4**
    - **Property 3: Delivery Failure Recording**
    - **Validates: Requirements 1.5**
    - **Property 4: Cancellation Recording**
    - **Validates: Requirements 1.6**

- [ ] 4. Backend: Commission Service Extension
  - [~] 4.1 Implement accrueProjectOrderCommission() method
    - Check if commission already accrued (idempotent check)
    - Validate project order status is DELIVERED
    - Calculate commission: margin = total - sum(item.unitPrice * item.quantity)
    - Create CommissionRecord with projectOrderId, status ACCRUED
    - Update ProjectOrder: set commissionAccrued = true, commissionAmount = margin
    - Update TraderProfile: increment commissionBalance by margin
    - Create CommissionLedgerEntry with entryType ACCRUED
    - Link CommissionRecord to DeliveryNote if exists
    - Wrap all operations in database transaction
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 8.1, 8.2, 8.3, 10.4_
  
  - [~] 4.2 Write property tests for commission calculation
    - **Property 5: Commission Calculation Correctness**
    - **Validates: Requirements 3.1, 8.2**
    - **Property 6: Commission Record Creation**
    - **Validates: Requirements 3.2, 8.3**
    - **Property 7: Trader Balance Update**
    - **Validates: Requirements 3.3**
    - **Property 8: Commission Ledger Entry Creation**
    - **Validates: Requirements 3.4**
  
  - [~] 4.3 Write property test for commission idempotence
    - **Property 9: Commission Accrual Idempotence**
    - **Validates: Requirements 3.5, 8.5**
    - Call accrueProjectOrderCommission multiple times
    - Verify only one CommissionRecord exists
    - Verify trader balance increased only once
  
  - [~] 4.4 Write unit tests for commission edge cases
    - Test commission with zero margin
    - Test commission with negative margin (should handle gracefully)
    - Test commission accrual failure (transaction rollback)
    - _Requirements: 3.6_

- [ ] 5. Backend: Delivery Note Service Integration
  - [~] 5.1 Extend DeliveryNote creation for ProjectOrders
    - Modify createDeliveryNote() to accept projectOrderId parameter
    - Generate unique delivery note number (DN-YYYY-NNNNNN format)
    - Populate items list from ProjectOrderItems (names and quantities only, no prices)
    - Populate customer details from ProjectOrder
    - Set deliveredBy to trader ID
    - _Requirements: 10.1, 10.2, 10.3_
  
  - [~] 5.2 Implement generateDeliveryNoteHTML() for ProjectOrders
    - Create HTML template for delivery notes
    - Include: delivery note number, customer info, delivery address, item list, delivery date, signature section
    - Exclude all pricing information
    - _Requirements: 2.4, 10.5_
  
  - [~] 5.3 Write property tests for delivery note generation
    - **Property 13: Delivery Note Creation on Shipped Status**
    - **Validates: Requirements 10.1, 10.2**
    - **Property 12: Delivery Note HTML Contains Required Fields and Excludes Prices**
    - **Validates: Requirements 2.4, 10.3**

- [ ] 6. Backend: Document Generation Service
  - [~] 6.1 Implement generateInvoiceHTML() for ProjectOrders
    - Create HTML template for project order invoices
    - Include: order number, customer info, trader info, item list with prices, totals, status
    - Reuse SubOrder invoice template structure
    - _Requirements: 2.1, 2.3_
  
  - [~] 6.2 Write property test for invoice HTML generation
    - **Property 11: Invoice HTML Contains Required Fields**
    - **Validates: Requirements 2.3**
    - Generate random project orders
    - Verify HTML contains all required fields

- [ ] 7. Backend: API Endpoints
  - [~] 7.1 Create ProjectOrdersController endpoints
    - GET /api/trader/project-orders/:id - Get project order details
    - PATCH /api/trader/project-orders/:id/status - Update status
    - POST /api/trader/project-orders/:id/delivery-failure - Report delivery failure
    - GET /api/trader/project-orders/:id/invoice-html - Generate invoice HTML
    - GET /api/trader/project-orders/:id/delivery-note-html - Generate delivery note HTML
    - POST /api/trader/project-orders/:id/delivery-note - Create delivery note
    - Add authorization guards (trader can only access their own orders)
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7_
  
  - [~] 7.2 Write property test for trader authorization
    - **Property 15: Trader Authorization**
    - **Validates: Requirements 6.7**
    - Generate random project orders assigned to different traders
    - Attempt access with wrong trader IDs
    - Verify access is denied with 403 error
  
  - [~] 7.3 Write unit tests for API endpoints
    - Test successful status update
    - Test unauthorized access
    - Test project order not found
    - Test invalid status transition
    - Test delivery failure reporting
    - _Requirements: 6.1, 6.2, 6.3_

- [~] 8. Checkpoint - Backend Testing
  - Run all backend tests (unit and property tests)
  - Verify all properties pass with 100+ iterations
  - Fix any failing tests
  - Ensure test coverage meets goals (80% line coverage, 75% branch coverage)
  - Ask the user if questions arise

- [ ] 9. Frontend: API Client Methods
  - [~] 9.1 Add ProjectOrder API methods to apiClient
    - getProjectOrder(id): Fetch project order details
    - updateProjectOrderStatus(id, status): Update status
    - reportProjectOrderDeliveryFailure(id, reason, notes): Report failure
    - getProjectOrderInvoiceHTML(id): Get invoice HTML
    - getProjectOrderDeliveryNoteHTML(id): Get delivery note HTML
    - generateProjectOrderDeliveryNote(id): Create delivery note
    - Location: frontend-trader/lib/api/client.ts
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_

- [ ] 10. Frontend: Project Order Details Page
  - [~] 10.1 Create ProjectOrderDetailsPage component
    - Location: frontend-trader/app/dashboard/project-orders/[id]/page.tsx
    - Set up state management (projectOrder, loading, updating, dialogs)
    - Implement fetchProjectOrder() to load data
    - Add useEffect to fetch on mount
    - _Requirements: 5.1_
  
  - [~] 10.2 Implement page header section
    - Display order number with badge
    - Display status badge with color coding
    - Display creation date
    - Add back button to project orders list
    - _Requirements: 5.1_
  
  - [~] 10.3 Implement progress stepper
    - Show visual stepper for: CONFIRMED → ASSIGNED → SHIPPED → DELIVERED
    - Highlight completed steps
    - Hide stepper for failed/cancelled orders
    - _Requirements: 5.1_
  
  - [~] 10.4 Implement action bar
    - Add "Print Order Details" button (always enabled)
    - Add "Print Delivery Note" button (enabled only for SHIPPED/DELIVERED)
    - Add "Update Status" button (context-sensitive based on current status)
    - Add "Report Delivery Failure" button (visible only when status is SHIPPED)
    - _Requirements: 2.5, 5.3_
  
  - [~] 10.5 Implement financial summary card
    - Display supplier price (amount paid to trader)
    - Display platform commission (if order is DELIVERED)
    - Display shipping cost (if applicable)
    - Display total order amount
    - Use color-coded sections (blue for supplier, purple for commission, green for total)
    - _Requirements: 5.2_
  
  - [~] 10.6 Implement customer information card
    - Display customer name with icon
    - Display customer phone (clickable tel: link)
    - Display customer email (clickable mailto: link)
    - Display shipping address (with Google Maps link)
    - Display order notes if present
    - Display payment method
    - _Requirements: 5.1_
  
  - [~] 10.7 Implement items list table
    - Display item name, quantity, unit price, total price
    - Show supplier price and selling price columns
    - Calculate and display row totals
    - _Requirements: 5.1_

- [ ] 11. Frontend: Status Management Dialogs
  - [~] 11.1 Implement status update dialog
    - Show confirmation dialog before status change
    - Display current and target status
    - Add loading state during update
    - Handle success and error responses
    - _Requirements: 5.4_
  
  - [~] 11.2 Implement delivery failure dialog
    - Add dropdown for failure reason selection (CUSTOMER_UNREACHABLE, CUSTOMER_REFUSED, WRONG_ADDRESS, DAMAGED_ITEMS, OTHER)
    - Add textarea for additional notes
    - Add loading state during submission
    - Handle success and error responses
    - _Requirements: 5.5_

- [ ] 12. Frontend: Printing Functionality
  - [~] 12.1 Implement handlePrintOrderDetails()
    - Call getProjectOrderInvoiceHTML API
    - Open HTML in new window
    - Trigger print dialog
    - Handle errors with toast notifications
    - _Requirements: 2.1_
  
  - [~] 12.2 Implement handlePrintDeliveryNote()
    - Try generateProjectOrderDeliveryNote first
    - Fall back to getProjectOrderDeliveryNoteHTML if generation fails
    - Open HTML in new window
    - Trigger print dialog
    - Handle errors with toast notifications
    - _Requirements: 2.2_

- [ ] 13. Frontend: Commission Display Integration
  - [~] 13.1 Update commission balance page
    - Modify query to include ProjectOrder commission records
    - Display order type (SubOrder/ProjectOrder) in commission list
    - Show order number, delivery date, commission amount, status
    - _Requirements: 4.1, 4.2_
  
  - [~] 13.2 Add commission display to project order details
    - Show commission amount in financial summary (only if DELIVERED)
    - Add commission status badge
    - _Requirements: 4.3_
  
  - [~] 13.3 Write property test for commission balance aggregation
    - **Property 10: Commission Balance Aggregation**
    - **Validates: Requirements 4.4**
    - Create random SubOrders and ProjectOrders with commissions
    - Verify total balance equals sum of all ACCRUED records

- [ ] 14. Backend: Backward Compatibility
  - [~] 14.1 Add null checks for new fields
    - Ensure queries handle null values for shippedAt, deliveredAt, etc.
    - Provide default values in API responses
    - _Requirements: 7.5_
  
  - [~] 14.2 Write property test for backward compatibility
    - **Property 18: Backward Compatibility**
    - **Validates: Requirements 7.5**
    - Query existing project orders without new fields
    - Verify no errors occur and null values are handled gracefully

- [ ] 15. Integration Testing
  - [~] 15.1 Write integration test for complete delivery flow
    - Create project order with CONFIRMED status
    - Update to SHIPPED (verify DeliveryNote created)
    - Update to DELIVERED (verify commission accrued, ledger entry created, balance updated)
    - Verify CommissionRecord linked to DeliveryNote
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 3.1, 3.2, 3.3, 3.4, 10.1, 10.4_
  
  - [~] 15.2 Write integration test for delivery failure flow
    - Create project order with SHIPPED status
    - Report delivery failure
    - Verify status changed to DELIVERY_FAILED
    - Update back to SHIPPED
    - Update to DELIVERED
    - Verify commission accrued correctly
    - _Requirements: 1.5, 1.3, 1.4, 3.1_
  
  - [~] 15.3 Write property test for terminal state immutability
    - **Property 16: Terminal State Immutability**
    - **Validates: Requirements 9.5, 9.6**
    - Generate project orders with DELIVERED or CANCELLED status
    - Attempt to change status to any other value
    - Verify all attempts fail with 400 error
  
  - [~] 15.4 Write property test for ledger entry consistency
    - **Property 17: Ledger Entry Structure Consistency**
    - **Validates: Requirements 8.4**
    - Create commission records from both SubOrders and ProjectOrders
    - Verify all ledger entries have the same structure
  
  - [~] 15.5 Write property test for commission and delivery note linking
    - **Property 14: Commission and Delivery Note Linking**
    - **Validates: Requirements 10.4**
    - Generate random project orders
    - Mark as DELIVERED
    - Verify CommissionRecord has deliveryNoteId reference

- [~] 16. Final Checkpoint - End-to-End Testing
  - Test complete flow in development environment
  - Verify all UI components render correctly
  - Test printing functionality in browser
  - Test status updates through UI
  - Test commission display in balance page
  - Verify error handling and validation
  - Run full test suite (unit + property + integration)
  - Ensure all 18 properties pass with 100+ iterations
  - Ask the user if questions arise

- [~] 17. Documentation and Cleanup
  - Add JSDoc comments to all new methods
  - Update API documentation with new endpoints
  - Add inline comments for complex logic
  - Remove any debug logging
  - Verify code follows project style guidelines

## Notes

- All tasks are required for complete implementation
- Each task references specific requirements for traceability
- Property tests validate universal correctness properties with 100+ iterations
- Unit tests validate specific examples and edge cases
- Integration tests validate end-to-end flows
- The implementation reuses existing SubOrder patterns to minimize new code
- All database operations use transactions to ensure atomicity
- Commission accrual is idempotent and can be safely retried
