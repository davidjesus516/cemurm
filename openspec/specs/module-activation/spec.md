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
