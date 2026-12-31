# Resultados del spike — estado de la línea de base

`spike-consolidated-report.md` lo genera `spike/generate_report.sh` (por defecto escribe en este
directorio). Es un artefacto generado: se regenera, no se edita a mano.

## Qué dice y qué no

Los tres spikes aparecen **PENDING a propósito**. Ausencia de medidas no es un PASS, y el generador
solo sabe convertir a veredicto lo que encuentra en CSV:

- **S1** — no hay ningún `audio-core-latency-*.csv` (0/4 plataformas). `spike/audio-core/` solo trae
  targets de dispositivo (iOS/Android/macOS/Windows); esta máquina es Linux y no puede producirlos.
  Además el parseo de `audio-interruptions-*.csv` importa `pandas`, que no está instalado.
- **S2** — el veredicto está fijado por un `sed` incondicional, así que seguiría PENDING aunque
  llegaran los CSV. Descubrimiento, heartbeat y failover sí se ejecutaron en loopback: 6/6 pares
  descubiertos, 150/100 filas de heartbeat, 143 filas por esclavo con relevo al matar al maestro
  (los `discovery_node*.log` locales, que `*.log` deja fuera del repo, y L4/L9 de
  `odd/tasks/spike-suite-modular.md`). Falta roaming real
  (2 APs + 3 dispositivos) y netem (root), que este entorno no tiene.
  **S2.1 corrige la medición de reloj**: las filas históricas de heartbeat por sí solas no
  acreditan desfase ≤0,5 ms. `test_heartbeat.sh` genera filas de heartbeat y filas `sync`
  con cuatro tiempos (`t1/t4` esclavo, `t2/t3` maestro), conservando el consolidado y los
  archivos `.master`, `.slave1`, `.slave2` como datos crudos. Publica desfase maestro menos
  esclavo, incertidumbre `RTT/2 + 2 µs` y cota `abs(offset)+uncertainty`; solo es PASS si
  cada muestra de ambos esclavos queda dentro de 0,5 ms. Intervalos ambiguos son
  INCONCLUSIVE (salida 1), no PASS; ausencia de peers/datos/intercambios es INVALID
  (salida 1). El harness aísla ejecuciones simultáneas mediante sesión única y espera
  READY de ambos esclavos antes del maestro; END cierra explícitamente la ventana.
  Respuestas antiguas/duplicadas no consumen la petición siguiente ni amplían su plazo;
  una respuesta con t4 posterior al deadline de 20 ms no se registra.
  Los cuatro inodes (consolidado y crudos) quedan bloqueados mediante `fcntl.flock`
  hasta terminar el análisis: `run.csv` y `run.csv.slave1` se solapan y se rechazan
  con salida 1 sin sobrescribir datos; familias distintas siguen siendo concurrentes.
  FIFO/symlinks finales se rechazan antes de abrir artefactos; `O_NONBLOCK|O_NOFOLLOW`
  más `fstat` evitan bloqueo por FIFO intercambiado durante la apertura. Se escribe
  mediante descriptores fijados (`/dev/fd`), sin archivos laterales de lock.
  Requiere directorios de confianza: no reemplazar/eliminar inodes bloqueados.
  READY/END tienen timeout de 5 s; teardown escala TERM a KILL tras 1 s por peer.
  Maestro y ambos esclavos reciben la duración solicitada (default 600 s); una prueba
  de argumentos con peers controlados cubre 620 s sin ejecutarlos. El esclavo managed
  sin END falla por sí mismo tras duración + 10 s. El reanálisis exige ocho columnas
  por fila (también rechaza filas vacías) y conserva el CSV byte por byte.
  T9 añade rechazo silencioso de SYNC con timestamps no finitos/fuera de `[0, 2^63)`,
  peticiones malformadas/truncadas y longitudes de respuesta que no caben en el buffer.
  `--analyze` también exige entrada regular no symlink con apertura no bloqueante y `fstat`:
  FIFO/symlink produce salida 1, stdout `❌ INVALID: analysis input must be a regular file, not a symlink`,
  stderr vacío, sin leer/modificar el contenido. TERM al PID del harness cancela supervisor y peers
  mediante teardown acotado (salida 1, `❌ INVALID: cancelled`, stderr vacío), no espera los 600 s.
  Los peers reales cancelados salen 1 sin el diagnóstico de END ausente; la expiración natural
  sin END sigue fallando con `Missing managed END`. La regresión real observa los tres peers,
  envía TERM solo al shell y exige su desaparición y salida exacta en menos de 5 s.
  READY ya estaba después de multicast join (R2-001 falsa). END no está autenticado;
  un END forjado puede causar INVALID por muestras faltantes, no aprobar evidencia incompleta
  (R1-002, riesgo de DoS conservado). T10 confirma y corrige TERM ignorado tras recoger
  peers: INT/TERM sigue activo durante consolidación y reanálisis, con la misma salida
  exacta de cancelación y sin PASS. Durante teardown se recuerda y difiere la cancelación,
  no se descarta. Los handlers INT/TERM se cambian juntos bajo máscara de señales;
  una segunda señal durante el cambio no puede saltarse el reap. Una prueba real lo cubre.
  Los dos veredictos se preparan en memoria y publican en una única escritura sin buffer:
  cancelar antes de publicar no expulsa un PASS parcial. La escritura es el límite de publicación;
  no se promete retractar salida ni atomicidad ante señales posteriores o cualquier dispositivo.
  La prueba pública pausa lectura/escritura CSV y publicación de slave2 con inyección temporal,
  usa peers reales de 1 s y exige salida en menos de 2 s sin descendientes; conserva crudos
  y entrada de reanálisis. El consolidado puede quedar incompleto si se interrumpe su escritura:
  no se debe tratar como informe válido. Las 24 regresiones conservan las 22 anteriores;
  detalles de causalidad y límites: documento §3 S2.1.
  FAIL añade `failing_seq` y `lower_bound_ms` como evidencia decisiva.
  Las regresiones locales incluyen dos ejecuciones simultáneas y arranque retrasado;
  no constituyen una medición de hardware ni un PASS de 600 s en CI.
  CI conserva los CSV también cuando falla. Reanálisis sin escritura:
  `bash spike/p2p-sync/test_heartbeat.sh --analyze <csv-consolidado>`.
  Loopback comparte reloj del host: no demuestra relojes físicos independientes,
  roaming, audio bajo pérdida ni S2 global; tampoco aprueba G2. Fórmulas y supuestos
  de incertidumbre: `docs/spike-suite-modular.md` §3, S2.1.
- **S3** — también está marcado PENDING por el generador, pero **sí está medido**: `corpus-load` 2/2,
  `perf` 3/3, `stress` 3/3 y `visual-parity` 2/2 = **10/10**. Los números y comandos están en L6–L9
  del registro ODD. El único criterio S3 que no se cumple es el **tamaño del wasm: 4,04 MB gzip
  frente al objetivo <3 MB** (el build usa `SINGLE_FILE=1`), así que el veredicto honesto de S3 es
  FAIL por tamaño, no PASS.

En resumen: la línea de base es correcta como línea de base, y no es el acta de cierre de G2. El
acta necesita los CSV de S1/S2 y una decisión sobre el tamaño del wasm de S3.

Los datos crudos que existan van en este directorio junto al informe; el generador toma
`audio-core-latency-<plataforma>.csv` y `audio-interruptions-<plataforma>.csv` de aquí.
