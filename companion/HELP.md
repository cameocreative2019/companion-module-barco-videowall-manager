## Barco Videowall Manager

This module controls and monitors Barco Videowall Manager systems through the REST API.

### Videowall Manager Setup

1. Open Videowall Manager.
2. Go to Menu > System Settings > Security.
3. Enable the REST API.
4. Copy the security key if the API is configured to require one.
5. Confirm the host/IP address and protocol of the Videowall Manager Edge device.

The module authenticates with `POST /api/v1/auth/key` and stores the returned session cookie. If the API returns `401 unauthorized`, the module automatically re-authenticates and retries the failed request once.

### Companion Configuration

- **Protocol**: Select `HTTP` or `HTTPS`. Some VwM systems redirect HTTP requests to HTTPS.
- **Videowall Manager Host/IP**: Hostname or IP address of the Edge device. Full URL inputs such as `https://192.168.10.1` are accepted and normalized. To use a custom port, include it in this field, for example `https://192.168.10.1:8443`.
- **Port**: The module automatically uses `80` for HTTP and `443` for HTTPS unless a custom port is included in the Host/IP field.
- **Security Key**: The VwM API security key. Leave blank only when the API has no key configured.
- **Allow Self-Signed HTTPS Certificate**: Allows connection to VwM systems using a private/self-signed HTTPS certificate. Enable only for trusted devices on trusted networks.
- **Enable Verbose Logging**: Logs raw API payloads to the Companion log for troubleshooting. Security keys are not logged.
- **Heartbeat Interval**: How often the module checks whether the wall is reachable.
- **Wall State Poll Interval**: How often common wall state is refreshed.
- **Diagnostics Poll Interval**: How often heavier device diagnostics are refreshed.
- **Brightness Command Debounce**: Collapses rapid brightness changes before sending them to the wall.
- **Request Timeout**: Maximum time to wait for each HTTP request.

### Actions

- Set wall power to `on`, `idle`, or `standby`.
- Set or adjust wall brightness percentage.
- Set or adjust absolute wall brightness.
- Activate a wall preset from a dropdown populated from the presets reported by VwM. The module stores the Barco preset ID and resolves the current preset name at execution time, so Barco-side preset renames do not break existing Companion buttons.
- Set wall OSD by exact OSD name, including `Off`.
- Refresh all state, refresh diagnostics, or reconnect/re-authenticate.

POST actions are sent through a single command queue so asynchronous Barco commands are not fired in parallel.

### Feedbacks and Variables

Feedbacks are based on cached wall state so button redraws do not make additional API calls. The module exposes variables for connection state, authentication, versions, wall name/size, power, brightness, active preset, health, alerts, device counts, diagnostics summaries, last action ID, last error, and session expiry.

Power presets include a `WAIT` feedback while the wall is transitioning to the requested power state. Custom buttons can use the **Command Pending** feedback for any in-flight command, or **Power Transition Pending** for a specific target power state. The same state is available as variables including `command_pending`, `command_status`, `pending_command`, `pending_power`, and `command_started_at`.

### Troubleshooting

- If the instance shows bad configuration, confirm the host field is set.
- If authentication fails, confirm the security key and that the REST API is enabled.
- If the browser forces HTTPS and reports the VwM web GUI as insecure, set **Protocol** to `HTTPS` and enable **Allow Self-Signed HTTPS Certificate**, or install a trusted certificate on the VwM system.
- If the module reports `UNABLE_TO_VERIFY_LEAF_SIGNATURE` or `unable to verify the first certificate`, enable **Allow Self-Signed HTTPS Certificate**.
- If the module reports connection failure, verify network reachability and the configured protocol/port.
- Enable verbose logging only while diagnosing issues, as it can produce large Companion logs.
