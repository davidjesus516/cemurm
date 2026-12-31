# Module activation

## Purpose

Keep authorized historical data available when an organization suspends Education. Module state is not a membership or permission grant.

## Requirements

### Requirement: Academic periods respect Education state

The server SHALL reject creation and modification of academic periods while Education is disabled for their organization. Existing tenant and role checks still apply.

#### Scenario: Suspend and resume a period

- **GIVEN** an authorized administrator has created a period
- **WHEN** the owner disables Education
- **THEN** authorized readers can still read the unchanged period, but cannot create or edit periods
- **AND** other organizations gain no access
- **WHEN** the owner re-enables Education
- **THEN** the original period is editable under its original identifier and normal validation rules.

### Requirement: Education enrollment writes respect module state

The server SHALL retain roster authorization before checking Education for enrollment and withdrawal. No exceptional withdrawal is permitted while suspended. Read policies and consent requirements remain in force.

#### Scenario: Preserve active and withdrawn episodes

- **GIVEN** an organization has both active and withdrawn enrollments
- **WHEN** the owner disables Education
- **THEN** authorized roster administrators cannot register or withdraw students
- **AND** each reader retains only the historical rows already visible to that reader
- **WHEN** the owner re-enables Education
- **THEN** the original episodes are unchanged and authorized operations resume under the usual consent rules.
