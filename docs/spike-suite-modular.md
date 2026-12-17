# Spike Suite Modular — Documento completo

**Rama**: `spike/suite-modular` | **Milestone**: #7 | **Duración**: 3 semanas (hasta 2026-10-30) | **Base**: `main`

---

## §1 Objetivo

Validar 3 núcleos críticos antes de comprometer Fase 1, cada uno respondiendo una pregunta clave con un criterio PASS medible en hardware real.

| Spike | Capa | Pregunta clave | Criterio PASS |
|-------|------|----------------|---------------|
| **S1** | 2A | ¿Es viable la latencia de audio round-trip para interpretación en vivo? | Latencia round-trip p99 ≤ 5 ms en iPad 8th / Android mid / Win laptop |
| **S2** | 3A | ¿Soporta el sync P2P failover y roaming sin interrupción de audio? | Failover < 1s, roaming < 2s, cero audio underruns bajo 10% packet loss |
| **S3** | 1B | ¿Renderiza Verovio WASM partituras reales con paridad visual y rendimiento? | Verovio WASM renderiza 5 partituras reales, transposición < 200 ms, mem < 150 MB |

> **Todos los tests corren en hardware físico. No emuladores.**

---

## §2 Estructura de directorios

```
spike/
├── audio-core/          # S1: CMake + oboe + cpal + bench Node
├── p2p-sync/            # S2: CMake + flatbuffers + chaos scripts
├── musicxml-layout/     # S3: Verovio WASM + Vitest visual regression
├── hardware/            # Scripts aprovisionamiento runners (Ansible/SSH)
├── results/             # CSV, gráficos, informes (git-lfs + GH Actions artifacts)
├── docs/
│   └── spike-suite-modular.md  # Este documento
├── README.md            # Quickstart
└── generate_report.sh   # Informe consolidado Gate G2
```

---

## §3 Los tres spikes

### S1 — Audio Core (capa 2A)

Build del ejemplo RhythmGame de oboe (Google) en 4 plataformas con CMake: Android (NDK), iOS (Xcode), macOS (Xcode), Windows (MSVC 2022).

Scripts:
- `build_android.sh`, `build_ios.sh`, `build_macos.sh`, `build_windows.sh` — clonan oboe v1.8.0 y compilan el target `RhythmGame`.
- `run_loopback_test.sh` — click 44.1 kHz → salida analógica → entrada → mide delta con `jack_iodelay`/`audiolatency`; 1000 iteraciones por dispositivo; CSV con p50/p95/p99.
- `run_interruption_tests.sh` — background→foreground, screen lock, call interruption; mide recovery time y artefactos.
- `generate_config_doc.sh` — rellena `audio-platform-config.md` con parámetros por plataforma y placeholders desde los CSVs.

Condicionante: requiere Focusrite 2i2 + cable TRS-TRS loopback y los 4 dispositivos físicos. Sin hardware no se mide latencia real.

### S2 — P2P Sync (capa 3A)

mDNS discovery + elección de líder, heartbeat UDP 20 ms con flatbuffers, inyección de caos con netem (10% loss), roaming AP primario → secundario, failover de maestro.

Scripts:
- `test_discovery.sh` — 3 nodos, verifica que todos se detecten mutuamente (N×(N−1) descubrimientos esperados).
- `test_heartbeat.sh [segundos [salida.csv]]` — maestro + 2 esclavos con IDs distintos; heartbeat cada 20 ms y medición bidireccional del desfase (target ≤ 0,5 ms). Compila la fuente actual en un directorio temporal; requiere `cc`, Python 3 (stdlib con `fcntl`, sin pandas) y `/dev/fd`.
- `test_heartbeat.sh --analyze salida.csv` — reanaliza el CSV consolidado sin modificarlo; exige archivo regular, no symlink, abierto con `O_RDONLY|O_NONBLOCK|O_NOFOLLOW` y validado por `fstat`. FIFO/symlink sale 1, stdout `❌ INVALID: analysis input must be a regular file, not a symlink` y stderr vacío; `--help` describe el contrato.
- `python3 spike/p2p-sync/test_clock_sync.py` (desde la raíz) — regresiones de protocolo maestro/esclavo, heartbeat, respuestas antiguas/duplicadas, READY/END, dos ejecuciones simultáneas con salidas distintas, rechazo de familias solapadas (también por defecto), rechazo previo de FIFO/symlinks en los cuatro artefactos, propagación de duración, respuesta posterior al deadline, desfase conocido, incertidumbre, datos inválidos y peers ausentes; usa archivos temporales aislados.
- `test_failover.sh` — mata maestro con SIGKILL, mide tiempo hasta nuevo heartbeat estable (target < 1 s).

`CMakeLists.txt` ya permite compilar los tres targets. El harness de heartbeat corre en loopback sin hardware extra.

**S2.1 — Qué mide realmente.** Cada heartbeat conserva su fila CSV (`master`/`slave`). Tras recibirlo, el esclavo envía `SYNC seq t1` por un socket UDP independiente al puerto de origen del maestro, que responde `SYNC seq t1 t2 t3`; el esclavo registra `t4` inmediatamente al recibirlo. `t1/t4` pertenecen al reloj monotónico del esclavo; `t2/t3`, al del maestro. El CSV añade filas `sync` con `t1,t2,t3,t4` en segundos, además de las columnas previas `role,node_id,seq,timestamp`. Se correlacionan secuencia, endpoint y eco de `t1`; no se resta recepción y envío del heartbeat como si fueran simultáneos. Respuestas UDP antiguas o duplicadas se ignoran hasta recibir la respuesta correlacionada, sin reiniciar el plazo fijo de 20 ms de la petición. Si `t4` supera ese deadline, se rechaza incluso una respuesta coincidente: `select` no garantiza que el proceso vuelva a ejecutarse antes del límite.

El harness genera una sesión única por ejecución (`--session token`, 1–63 caracteres sin espacios), añadida a `HB seq timestamp token` y `END token`. Cada esclavo filtra por sesión antes de escribir CSV; ejecuciones simultáneas pueden compartir el puerto multicast 6000 sin mezclar muestras. Antes de escribir datos crudos, el harness valida los cuatro artefactos (consolidado, `.master`, `.slave1`, `.slave2`) y toma bloqueos exclusivos no bloqueantes sobre todos sus inodes sin truncarlos; los conserva hasta terminar el análisis. Una segunda invocación con cualquier artefacto compartido, incluso `run.csv` frente a `run.csv.slave1`, sale 1 con `Output CSV is already in use` en stderr, sin sobrescribir datos. Salidas distintas sin solapamiento siguen siendo concurrentes. FIFO, symlinks finales y otros archivos no regulares se rechazan antes de abrir cualquier artefacto con `Output artifacts must be regular files, not symlinks` en stderr (salida 1). La apertura usa `O_NOFOLLOW|O_NONBLOCK` y valida `fstat`, evitando bloqueo si aparece un FIFO entre validación y apertura; las escrituras y el análisis usan descriptores fijados, no reabren rutas de usuario. No crea archivos de lock. Los directorios deben ser de confianza: no eliminar ni reemplazar inodes durante la ejecución; los locks son cooperativos. El CLI anterior sin sesión sigue aceptando heartbeats sin token. `heartbeat_test --help` documenta las opciones adicionales: `--ready` imprime `READY` después de unirse al grupo; `--managed` requiere sesión y espera `END`; si falta, el binario sale 1 con `Missing managed END` en stderr al alcanzar duración + 10 s (INT/TERM también sale 1, pero sin ese diagnóstico: es cancelación, no expiración natural). El harness espera ambos READY antes de iniciar el maestro, y el maestro envía END tras servir el último intervalo de heartbeat. Los plazos de control son 5 s para READY/END y duración + 10 s para maestro: pérdida de END o peer atascado produce INVALID, nunca una aprobación parcial. La limpieza envía TERM y espera como máximo 1 s por peer antes de KILL y otra espera acotada de 1 s, también ante un peer atascado. El harness pasa la duración solicitada a maestro y ambos esclavos (600 s por defecto); la regresión de argumentos verifica 620 s mediante peers controlados, sin esperar 620 s. No hay `sleep 0.2` ni expiración anticipada del esclavo.

**T9 — seguridad y cancelación.** R1-001 confirmado: `snprintf` devuelve el tamaño requerido, no los bytes almacenados; `SYNC 1 1e308` podía provocar una lectura fuera del buffer al responder. El maestro ahora ignora timestamps no finitos o fuera de `[0, 2^63)` segundos, contenido sobrante, NUL incrustado y datagramas que llenan el buffer de recepción; solo envía si la longitud formateada cabe íntegramente en el buffer. Una petición rechazada no produce respuesta; las peticiones normales conservan el intercambio. R1-003 confirmado: el reanálisis reutiliza la apertura regular no bloqueante y el descriptor fijado, sin leer FIFO ni seguir symlinks. R3-001 confirmado: Bash espera al supervisor Python mediante `wait` interrumpible; INT/TERM al PID del shell se propaga al supervisor, que cancela el trabajo y recoge todos sus peers con la escalada acotada existente, sin esperar los 600 s. La creación/registro de cada peer difiere señales de cancelación para no dejar un hijo sin registrar; los hijos recuperan la máscara original. Cancelación produce salida 1, stdout `❌ INVALID: cancelled` y stderr vacío una vez iniciado el supervisor. Los peers C cancelados salen 1 sin imprimir `Missing managed END`; el maestro cancelado no anuncia END como si hubiera completado la ventana. La expiración natural de un esclavo managed sin END conserva salida 1 y su diagnóstico. Una regresión con los tres peers reales en loopback espera filas crudas antes de enviar TERM únicamente al PID del harness, exige la salida exacta y comprueba que supervisor y peers desaparecen en menos de 5 s; otra comprueba directamente la salida no-cero y stderr vacío de ambos roles cancelados.

**T10 — cancelación durante análisis (S2.1).** Las hipótesis R1-001/R3-001 del review `review-9dc99d450158b586` se confirman: el `finally` dejaba SIG_IGN instalado tras recoger los peers. Con lectura/consolidación ralentizada determinísticamente, TERM al shell no detenía el supervisor y, al liberar la pausa, imprimía PASS pese a cancelar (shell salida 1, stderr vacío). Ahora INT/TERM conserva el mismo diagnóstico `❌ INVALID: cancelled`, salida 1 y stderr vacío también durante consolidación y `--analyze`. La limpieza difiere las señales, recuerda la cancelación y la ejecuta después de recoger los peers; reinstala el handler antes de analizar, nunca ignora permanentemente la señal. Una regresión pública añade cuatro escenarios con `sitecustomize` temporal que pausa `csv.reader`, `DictWriter.writerows` o `sys.stdout.write` antes de publicar slave2: usa peers reales de 1 s, exige cancelación en menos de 2 s, ausencia de PASS y descendientes, crudos intactos y consolidado previo intacto antes de escribir (o incompleto si ya empezó la escritura). El reanálisis conserva su entrada. No hace atómica la consolidación: un archivo interrumpido no es evidencia completa. El escenario de publicación reprodujo un PASS de slave1 expulsado del buffer junto a INVALID al cancelar antes de slave2. Ahora ambos veredictos se preparan en memoria y se envían juntos mediante una sola llamada `sys.stdout.write`, con Python sin buffer (`-u`): antes de esa llamada no hay PASS pendiente que el handler o el cierre del intérprete pueda expulsar. Esa escritura es el límite de publicación; no se promete retractar salida ni atomicidad ante señales arbitrarias una vez iniciada la escritura o sobre cualquier dispositivo de salida. El aviso R1-001 del review aprobado de T10 también se reprodujo: una segunda señal entre las instalaciones TERM/INT abandonaba el reap y dejaba peers vivos. Ambos handlers se cambian ahora bajo máscara de INT/TERM, tanto al entrar como al salir de cleanup; la señal pendiente se entrega con la pareja de handlers ya instalada. Una prueba con peers reales inyecta SIGINT justo después de instalar TERM diferido y exige el mismo diagnóstico único y desaparición de todos los descendientes. Las 24 pruebas conservan las 22 anteriores; el umbral no cambia. El aviso de permisos R1-002 de ese review corresponde a la apertura, no al manejo de señales; no se cambia ese diagnóstico en T10.

R2-001 es una advisory falsa: `IP_ADD_MEMBERSHIP` ya se ejecutaba antes de `READY`; no se cambió ese orden. R1-002 describe una denegación de servicio posible, no un falso PASS: el token de sesión se anuncia en multicast y **no autentica** END. Un END forjado puede cerrar un esclavo prematuramente, pero el maestro conserva su ventana completa y el análisis exige exactamente las mismas secuencias de heartbeat y sync en ambos esclavos que en el maestro; cualquier muestra omitida produce INVALID antes de imprimir PASS. Si no se omite ninguna muestra, la evidencia y el umbral siguen íntegros. No se añade autenticación a este spike; redes no confiables siguen fuera de la garantía. Las cinco regresiones nuevas usan UDP/CLI públicos y scratch aislado; se conservan las 17 previas y el criterio de 0,500 ms.

- Desfase estimado **maestro menos esclavo**: `((t2-t1)+(t3-t4))/2`.
- RTT de red: `(t4-t1)-(t3-t2)`; excluye procesamiento del maestro.
- Incertidumbre: `RTT/2 + 2 µs` (margen de resolución/serialización; el binario exige resolución monotónica ≤1 µs). Sin suponer simetría, el desfase está entre `t3-t4` y `t2-t1`, ampliados por ese margen. Colas y scheduling quedan dentro de la incertidumbre, no se etiquetan como desfase.
- **PASS** solo si **todas** las muestras de ambos esclavos cumplen `abs(offset)+uncertainty ≤ 0,5 ms`. Intervalo completamente fuera del objetivo: **FAIL**; intervalo que cruza el límite: **INCONCLUSIVE**, nunca PASS. El resumen muestra la muestra con mayor cota absoluta, no una media que oculte outliers. En FAIL añade `failing_seq` y `lower_bound_ms` de la muestra con mayor `abs(offset)-uncertainty`: identifica la evidencia decisiva incluso si la mayor cota superior pertenece a otra muestra inconcluyente.
- FAIL, INCONCLUSIVE e INVALID salen con código **1** (PASS: **0**). Falta de maestro, heartbeat, esclavo esperado o intercambio completo para un heartbeat, secuencias duplicadas, CSV vacío, filas con más o menos de ocho columnas (incluidas filas vacías), sintaxis CSV inválida, tiempos no finitos, orden inválido o RTT negativo: INVALID. Los archivos exactos `.master`, `.slave1`, `.slave2` se consolidan sin glob que pueda incluir datos antiguos.

La estimación supone desfase aproximadamente constante durante cada intercambio y tránsito no negativo; no estima deriva de frecuencia, no ajusta relojes ni demuestra sincronización de audio. Un runner saturado puede producir INCONCLUSIVE legítimo: no se eleva el umbral ni se descartan sus muestras. En loopback los procesos comparten el reloj del sistema: se valida protocolo y cota, **no relojes físicos independientes**. Esto no establece failover en hardware, roaming, comportamiento entre APs ni cero underruns bajo pérdida; S2 sigue parcial hasta medir esos escenarios en dispositivos.

### S3 — MusicXML Layout (capa 1B)

Verovio WASM custom build (módulos musicxml, layout, transpose, mei), integración en PWA, corpus de 5 partituras, benchmarks, paridad visual vs PDF, stress 50 páginas.

Scripts y tests:
- `build_verovio_wasm.sh` — clona Verovio v4.4.0, compila con Emscripten 3.1.50, verifica < 3 MB gzipped.
- `package.json` — vitest scripts: `test:corpus-load`, `test:perf`, `test:visual-parity`, `test:stress`.
- `vite.config.ts` — Vite con COOP/COEP headers (requerido por WASM multihilo/shared array buffer).
- `tests/corpus-load.test.ts` — carga 5 partituras sin crashes.
- `tests/perf.test.ts` — first paint < 500 ms p99, reflow < 300 ms p99, transposición ±6 st < 200 ms p99.
- `tests/visual-parity.test.ts` — pixel-diff ≤ 2% vs PDFs de referencia (MuseScore headless).
- `tests/stress.test.ts` — 50 páginas, memoria < 150 MB, 60 fps.

Faltas: carpeta `spike/musicxml-layout/corpus/` con las 5 partituras; `visual-parity.test.ts` usa APIs de navegador no disponibles en Vitest node environment y el `diffPercent` está hardcodeado.

---

## §4 Hardware requerido (4 perfiles)

| Perfil | Dispositivo | OS | Uso |
|--------|-------------|-----|-----|
| Orquesta (baseline) | iPad 8th gen (A12) | iOS 17+ | S1, S2, S3 |
| Rock/BYOD Android | Samsung Galaxy A53 / Pixel 6a | Android 12+ | S1, S2, S3 |
| Rock/BYOD Windows | Laptop i5-8250U / Ryzen 5 3500U | Win10 21H2 / Win11 | S1, S2, S3 |
| Red / Caos | 2× Ubiquiti U6-Lite (AP primario + secundario) | — | S2.3, S2.4 |
| Instrumentación | Focusrite 2i2 + cable TRS-TRS (loopback) | — | S1.2 |

Los runners self-hosted para CI deben etiquetarse: `spike-ios`, `spike-android`, `spike-windows`, `spike-macos`, `spike-linux-router`.

---

## §5 Quickstart por spike

### S1 — Audio Core

```bash
cd spike/audio-core
# 1. Compilar oboe RhythmGame example en 4 plataformas
# 2. Implementar loopback test (issue #320)
# 3. Correr 1000 iteraciones por dispositivo (issue #321)
# 4. Probar interrupciones (issue #322)
# 5. Documentar config óptima (issue #323)
```
Entregable: `spike/results/audio-core-latency.csv`, `audio-interruptions.csv`, `audio-platform-config.md`

### S2 — P2P Sync

```bash
cd spike/p2p-sync
# 1. mDNS discovery + leader election (issue #324)
# 2. Heartbeat UDP 20ms + flatbuffers (issue #325)
# 3. Inyectar netem 10% loss (issue #326)
# 4. Roaming AP primario → secundario (issue #327)
# 5. Failover maestro (issue #328)
# 6. Integración S1+S2 (issue #329)
```
Entregable: `spike/results/p2p-*.csv`, `integration-s1-s2.csv`

### S3 — MusicXML Layout

```bash
cd spike/musicxml-layout
# 1. Compilar Verovio WASM custom (issue #330)
# 2. Integrar en PWA + cargar corpus 5 partituras (issue #331)
# 3. Benchmarks: first paint, reflow, transposición (issue #332)
# 4. Visual parity vs PDF (issue #333)
# 5. Stress 50 páginas (issue #334)
```
Entregable: `spike/results/musicxml-*.csv`, screenshots diff

---

## §6 Cronograma y gates

| Semana | Lunes–Miércoles | Jueves | Viernes |
|--------|-----------------|--------|---------|
| **1** | Ejecución S1.1–S1.3, S2.1–S2.2, S3.1–S3.2 | S1.4, S2.3, S3.3 | S1.5, S2.4, S3.4 |
| **2** | **G1 Revisión** (día 5) → ¿algún spike bloqueado? | S2.5, S3.5 | **Integración S1+S2** (S2.6) |
| **3** | Ejecución final completa | **G2 Decisión** (día 10) → Go/Partial/No-Go | Informe consolidado + presentación |

### Gate G1 (día 5)

¿Algún spike FAIL duro? → Re-plan o kill ese spike.

### Gate G2 (día 10)

¿Todos PASS? → Go Fase 1. ¿Parciales? → Scope Fase 1 = solo módulos PASS.

### Gate G3 (día 15)

Comité aprueba presupuesto Fase 1 con estimaciones validadas.

---

## §7 Estimación Fase 1 (post-spike)

| Módulo | Spike | Esfuerzo Fase 1 (semanas) | Riesgo residual | Dependencias |
|--------|-------|---------------------------|-----------------|--------------|
| Audio Core (2A) | S1 | TBD | TBD | S2 (sync) |
| P2P Sync (3A) | S2 | TBD | TBD | S1 (clock) |
| MusicXML Layout (1B) | S3 | TBD | TBD | Verovio upstream |
| PDF Engine (1A) | — | TBD | TBD | Pdfium / PDFKit |
| WebSockets/SSE (3B) | — | TBD | TBD | Go/Node backend |
| DRM (4A/4B) | — | **Fase 2** | — | — |

Rellenar tras G2 con datos reales de `spike/results/`.

---

## §8 Definition of Done global (Cierre Spike)

- [ ] 3 informes S1/S2/S3 en `spike/results/` con raw data adjunto
- [ ] G2 resuelto (Go / Partial Go / No-Go) con acta firmada
- [ ] Estimación Fase 1 rellena en este documento §7
- [ ] Known issues triados: `blocker` / `workaround` / `deferred`
- [ ] Hardware devuelto / inventariado
- [ ] PR `spike/suite-modular` → `main` con *squash* solo de resultados + doc actualizado

---

## §9 Riesgos conocidos (del doc spike)

| Spike | Riesgo | Mitigación |
|-------|--------|------------|
| S1 | WASAPI Exclusive bloqueado en algunos OEM Windows | Probar modo shared como fallback; documentar |
| S1 | Android OBoE HAL buggy en dispositivos específicos | Lista negra conocida; probar 2+ dispositivos Android |
| S2 | mDNS no cruza VLANs | Requerir mDNS reflector en red gestionada |
| S2 | Leader election split-brain con 20+ nodos | Validar quorum simple; fuera de scope spike (solo 3 nodos) |
| S3 | Verovio lyrics alignment en melismas (bug #1247) | Spot-check manual; documentar como known issue |
| S3 | Font embedding Bravura/Gonville +1.2 MB | Subsetting dinámico en Fase 1 |

---

## §10 Enlaces útiles

- **Quickstart**: `spike/README.md`
- **CI Workflow**: `.github/workflows/spike.yml`
- **Informe consolidado**: `spike/generate_report.sh` (Gate G2)
- **Milestone**: https://github.com/davidjesus516/cemurm/milestone/7
- **Issues S1**: `label:S1` | **S2**: `label:S2` | **S3**: `label:S3`
- **Provisioning hardware**: `spike/hardware/inventory.yml`, `spike/hardware/provision.yml`

---

*Última actualización: 2026-10-10 — v1.0 (basado en spike/README.md)*
