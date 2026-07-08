export type PowerState = 'on' | 'idle' | 'standby'
export type SeverityState = 'ok' | 'warning' | 'error'

export type BarcoErrorBody = {
	error?: {
		code: number
		errors?: Array<{
			domain?: string
			location?: string
			locationType?: string
			reason?: string
		}>
		message: string
	}
}

export type AuthResponse = {
	expiresIn: number
	kind: 'auth#token'
	scope: 'API'
}

export type VersionResponse = {
	kind: string
	version: string
}

export type BrightnessResponse = {
	kind: string
	brightness: number | null
	minimum: number
	maximum: number
}

export type ActionResponse = {
	actionId: string
	issuedBy: string
	kind: 'action#response'
	result: 'accepted'
}

export type WallPowerResponse = {
	kind: string
	power: PowerState
}

export type WallPreset = {
	kind: string
	id: string
	name: string
	active: boolean
}

export type WallPresetsResponse = {
	kind: string
	presets: WallPreset[]
}

export type WallSizeResponse = {
	kind: string
	width: number
	height: number
}

export type WallNameResponse = {
	kind: string
	name: string[]
}

export type Position = {
	column: number
	row: number
}

export type ProcessorRef = {
	id: string
	refNumber: number
}

export type DisplayRef = {
	id: string
	position: Position
}

export type WallDeviceResponse = {
	kind: string
	processors?: ProcessorRef[]
	displays: DisplayRef[]
}

export type WallHealthResponse = {
	kind: string
	health: SeverityState
}

export type AlertValue = {
	code?: string
	type?: SeverityState
}

export type WallAlertResponse = {
	kind: string
	processors?: Array<ProcessorRef & { alerts: AlertValue | AlertValue[] }>
	displays: Array<DisplayRef & { alerts: AlertValue | AlertValue[] }>
}

export type TemperatureMap = Record<string, number>
export type RuntimeMap = Record<string, number>

export type WallTemperatureResponse = {
	kind: string
	processors?: Array<ProcessorRef & { temperatures: TemperatureMap }>
	displays: Array<DisplayRef & { temperatures: TemperatureMap }>
}

export type WallOsdResponse = {
	kind: string
	osd: string[]
}

export type DeviceTemperatureResponse = (ProcessorRef | DisplayRef) & {
	kind: string
	temperatures: TemperatureMap
}

export type DeviceFanSpeedResponse = ProcessorRef & {
	kind: string
	speed: number
}

export type AllDeviceFanSpeedResponse = {
	kind: string
	processors: DeviceFanSpeedResponse[]
}

export type DeviceRuntimeResponse = (ProcessorRef | DisplayRef) & {
	kind: string
	runtimes: RuntimeMap
}

export type AllDeviceRuntimeResponse = {
	kind: string
	processors?: Array<ProcessorRef & { runtimes: RuntimeMap }>
	displays: Array<DisplayRef & { runtimes: RuntimeMap }>
}

export type DeviceHealthResponse = (ProcessorRef | DisplayRef) & {
	kind: string
	health: SeverityState
}

export type AllDeviceHealthResponse = {
	kind: string
	processors?: Array<ProcessorRef & { health: SeverityState }>
	displays?: Array<DisplayRef & { health: SeverityState }>
}

export type DeviceAlertResponse = {
	kind: string
	processor?: ProcessorRef & { alerts: AlertValue[] }
	display?: DisplayRef & { alerts: AlertValue[] }
}

export type AllDeviceAlertResponse = WallAlertResponse

export type AllDevicePowerResponse = {
	kind: string
	processors?: Array<ProcessorRef & { power: PowerState }>
	displays: Array<DisplayRef & { power: PowerState }>
}

export type BarcoState = {
	connected: boolean
	authenticated: boolean
	apiVersion?: string
	vwmVersion?: string
	wallName?: string
	wallSize?: WallSizeResponse
	power?: PowerState
	brightness?: BrightnessResponse
	absoluteBrightness?: BrightnessResponse
	presets: WallPreset[]
	osdOptions: string[]
	lastOsd?: string
	health?: SeverityState
	wallAlerts?: WallAlertResponse
	wallTemperature?: WallTemperatureResponse
	wallDevices?: WallDeviceResponse
	deviceFanSpeed?: AllDeviceFanSpeedResponse
	deviceRuntime?: AllDeviceRuntimeResponse
	deviceHealth?: AllDeviceHealthResponse
	deviceAlerts?: AllDeviceAlertResponse
	devicePower?: AllDevicePowerResponse
	commandPending: boolean
	commandStatus?: string
	pendingCommand?: string
	pendingPower?: PowerState
	commandStartedAt?: string
	lastActionId?: string
	lastErrorCode?: string
	lastErrorMessage?: string
	lastRefresh?: string
	sessionExpiresAt?: string
}

export const emptyBarcoState = (): BarcoState => ({
	connected: false,
	authenticated: false,
	commandPending: false,
	presets: [],
	osdOptions: [],
})
