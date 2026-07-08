import type ModuleInstance from './main.js'
import type { BarcoState } from './apiTypes.js'

export type VariablesSchema = {
	connection_status: string
	authenticated: string
	api_version: string
	vwm_version: string
	wall_name: string
	wall_size: string
	power: string
	brightness: string
	brightness_minimum: string
	brightness_maximum: string
	absolute_brightness: string
	absolute_brightness_minimum: string
	absolute_brightness_maximum: string
	active_preset: string
	preset_count: string
	health: string
	alert_count: string
	osd_option_count: string
	last_osd: string
	processor_count: string
	display_count: string
	device_power_summary: string
	command_pending: string
	command_status: string
	pending_command: string
	pending_power: string
	command_started_at: string
	max_temperature: string
	max_fan_speed: string
	max_runtime: string
	last_action_id: string
	last_error_code: string
	last_error_message: string
	last_refresh: string
	session_expires_at: string
}

type VariableHost = {
	setVariableDefinitions(definitions: Record<keyof VariablesSchema, { name: string }>): void
	setVariableValues(values: Partial<Record<keyof VariablesSchema, string>>): void
}

export function UpdateVariableDefinitions(self: ModuleInstance): void {
	const instance = self as unknown as VariableHost
	instance.setVariableDefinitions({
		connection_status: { name: 'Connection status' },
		authenticated: { name: 'Authenticated' },
		api_version: { name: 'API version' },
		vwm_version: { name: 'Videowall Manager version' },
		wall_name: { name: 'Wall name' },
		wall_size: { name: 'Wall size' },
		power: { name: 'Wall power state' },
		brightness: { name: 'Wall brightness percent' },
		brightness_minimum: { name: 'Wall brightness minimum' },
		brightness_maximum: { name: 'Wall brightness maximum' },
		absolute_brightness: { name: 'Wall absolute brightness' },
		absolute_brightness_minimum: { name: 'Wall absolute brightness minimum' },
		absolute_brightness_maximum: { name: 'Wall absolute brightness maximum' },
		active_preset: { name: 'Active preset' },
		preset_count: { name: 'Preset count' },
		health: { name: 'Wall health' },
		alert_count: { name: 'Alert count' },
		osd_option_count: { name: 'OSD option count' },
		last_osd: { name: 'Last OSD set' },
		processor_count: { name: 'Processor count' },
		display_count: { name: 'Display count' },
		device_power_summary: { name: 'Device power summary' },
		command_pending: { name: 'Command pending' },
		command_status: { name: 'Command status' },
		pending_command: { name: 'Pending command' },
		pending_power: { name: 'Pending power state' },
		command_started_at: { name: 'Command started at' },
		max_temperature: { name: 'Maximum reported temperature' },
		max_fan_speed: { name: 'Maximum fan speed' },
		max_runtime: { name: 'Maximum runtime' },
		last_action_id: { name: 'Last action ID' },
		last_error_code: { name: 'Last error code' },
		last_error_message: { name: 'Last error message' },
		last_refresh: { name: 'Last refresh timestamp' },
		session_expires_at: { name: 'Session expires at' },
	})
}

export function UpdateVariableValues(self: ModuleInstance, state: BarcoState): void {
	const instance = self as unknown as VariableHost
	const activePreset = state.presets.find((preset) => preset.active)
	const processorCount = state.wallDevices?.processors?.length ?? 0
	const displayCount = state.wallDevices?.displays.length ?? 0

	instance.setVariableValues({
		connection_status: state.connected ? 'connected' : 'disconnected',
		authenticated: state.authenticated ? 'yes' : 'no',
		api_version: state.apiVersion ?? '',
		vwm_version: state.vwmVersion ?? '',
		wall_name: state.wallName ?? '',
		wall_size: state.wallSize ? `${state.wallSize.width} x ${state.wallSize.height}` : '',
		power: state.power ?? '',
		brightness: formatNullableNumber(state.brightness?.brightness),
		brightness_minimum: formatNullableNumber(state.brightness?.minimum),
		brightness_maximum: formatNullableNumber(state.brightness?.maximum),
		absolute_brightness: formatNullableNumber(state.absoluteBrightness?.brightness),
		absolute_brightness_minimum: formatNullableNumber(state.absoluteBrightness?.minimum),
		absolute_brightness_maximum: formatNullableNumber(state.absoluteBrightness?.maximum),
		active_preset: activePreset?.name ?? '',
		preset_count: String(state.presets.length),
		health: state.health ?? '',
		alert_count: String(countAlerts(state)),
		osd_option_count: String(state.osdOptions.length),
		last_osd: state.lastOsd ?? '',
		processor_count: String(processorCount),
		display_count: String(displayCount),
		device_power_summary: summarizePower(state),
		command_pending: state.commandPending ? 'yes' : 'no',
		command_status: state.commandStatus ?? '',
		pending_command: state.pendingCommand ?? '',
		pending_power: state.pendingPower ?? '',
		command_started_at: state.commandStartedAt ?? '',
		max_temperature: formatNullableNumber(
			maxNestedValue(state.wallTemperature?.processors, state.wallTemperature?.displays, 'temperatures'),
		),
		max_fan_speed: formatNullableNumber(maxValue(state.deviceFanSpeed?.processors.map((processor) => processor.speed))),
		max_runtime: formatNullableNumber(
			maxNestedValue(state.deviceRuntime?.processors, state.deviceRuntime?.displays, 'runtimes'),
		),
		last_action_id: state.lastActionId ?? '',
		last_error_code: state.lastErrorCode ?? '',
		last_error_message: state.lastErrorMessage ?? '',
		last_refresh: state.lastRefresh ?? '',
		session_expires_at: state.sessionExpiresAt ?? '',
	})
}

function countAlerts(state: BarcoState): number {
	const wallAlerts = [...(state.wallAlerts?.processors ?? []), ...(state.wallAlerts?.displays ?? [])]
	const deviceAlerts = [...(state.deviceAlerts?.processors ?? []), ...(state.deviceAlerts?.displays ?? [])]
	return [...wallAlerts, ...deviceAlerts].reduce((count, item) => count + countAlertValue(item.alerts), 0)
}

function countAlertValue(alerts: unknown): number {
	if (Array.isArray(alerts)) return alerts.filter((alert) => Boolean(alert?.code || alert?.type)).length
	if (alerts && typeof alerts === 'object' && ('code' in alerts || 'type' in alerts)) return 1
	return 0
}

function summarizePower(state: BarcoState): string {
	const values = [...(state.devicePower?.processors ?? []), ...(state.devicePower?.displays ?? [])].map(
		(device) => device.power,
	)
	if (values.length === 0) return ''

	const counts = new Map<string, number>()
	for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
	return [...counts.entries()].map(([power, count]) => `${power}: ${count}`).join(', ')
}

function maxNestedValue<T extends string>(
	processors: Array<Record<T, Record<string, number>>> | undefined,
	displays: Array<Record<T, Record<string, number>>> | undefined,
	key: T,
): number | undefined {
	const values = [...(processors ?? []), ...(displays ?? [])].flatMap((item) => Object.values(item[key]))
	return maxValue(values)
}

function maxValue(values: number[] | undefined): number | undefined {
	if (!values || values.length === 0) return undefined
	return Math.max(...values)
}

function formatNullableNumber(value: number | null | undefined): string {
	return value === null || value === undefined ? '' : String(value)
}
