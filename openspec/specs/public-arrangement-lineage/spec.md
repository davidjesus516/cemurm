# Public arrangement lineage

## Requirements

### Copy provenance
A standalone copy made through `copy_public_song_to_repertoire` SHALL record its source public entry in database-owned private state. Clients SHALL NOT supply or modify that recorded provenance. Copy return values and standalone copy semantics remain unchanged; live linked synchronization is out of scope.

### Publication
Publishing a recorded copy SHALL carry its recorded public source into the new public entry's lineage. Existing license, owner, duplicate, date-of-birth and guardian guards and the RPC signature SHALL remain unchanged. Original contributions and the prior optional-lineage contract remain supported. Withdrawing a source SHALL NOT erase the fact that a published copy is derivative.

### Catalog
The catalog SHALL identify derivative arrangements and show the source title only when that source is present in the reader's existing live catalog rows. Unavailable sources SHALL show only “Derivative arrangement”. No additional public read grants, private source metadata or chart content SHALL be exposed.
