# Basic concepts - data model

The followings are the basic conceps of the movingobject.co and its APIs - use the supported reads in [API/onboarding](api.md) for implementation details.

## Objects, devices and observations

- **Moving object** (`moving_object`, `mo_id`): the real-world entity being tracked, such as a person or vehicle. Its identity is independent of any tracking device.
- **Tracking device** (`tracking_device`, `device_id`): a telemetry source. Temporal `mo_device_assignment` records link devices to moving objects; assignments can change over time and control which device observations contribute to derived signals.
- **Device message** (`device_message`): a raw parsed device observation, including protocol, location and state fields. Coordinate-free messages such as heartbeats are valid raw data.
- **Data container** (`data_container`): a logical storage grouping and physical partitioning key, often associated with an event or dataset. It is not a user permission scope, and knowing its name does not authorize reads.

## Traces, signals and samples

```text
Moving object + data container
  └─ Trace (trace_id; unique per mo_id + data_container)
       ├─ Location signal (trace_signal_id; location.v1)
       │    └─ Timestamped location samples
       └─ Device-state signal (trace_signal_id; device_state.v1)
            └─ Timestamped device-state samples
```

A **trace** (`trace`) identifies one object's history in one container; it is not a device or a map configuration. A **trace signal** (`trace_signal`) is one typed series within that trace, unique per `(trace_id, signal_type)`. A **sample** (`trace_signal_sample`) holds generated/received timestamps and a typed value.

Location values include coordinates and optional altitude, speed and course; device-state values include battery, satellites and communication status. Signals are source-agnostic: GPS fixes and located checkpoint observations can share one location signal. This partner API exposes only `location.v1` and `device_state.v1`, not every internal signal type or field.

Discovery and history calls use **`trace_signal_id`**, as do realtime channels (`trace-signals:<trace_signal_id>`); do not substitute a parent `trace_id`, `mo_id` or `device_id`. The direct history API returns sample IDs and precise cursor timestamps as strings; preserve them unchanged when paging. See [wire contracts](api.md#2-direct-trace-signals).

## Viewport: optional presentation

A **viewport** (`viewport`) is a configured map/selection. Its **items** (`viewport_item`) bind parent traces through `source_trace_id`, with labels, grouping, source-driver settings and saved time ranges (`viewport_item_range`). A driver resolves the trace's typed signals. Reusable static routes/points (`map_object`) attach separately through `viewport_map_object`; they are not telemetry samples.

Independent apps can discover and read signals without a viewport. Reusing a viewport provides selection/presentation metadata, not extra telemetry permissions. Saved display ranges and temporal device assignments are also not authorization grants: backend role bindings and independent typed publications determine access. Raw-message and trace-signal permissions are separate; see [access levels and trade-offs](access-levels.md).
