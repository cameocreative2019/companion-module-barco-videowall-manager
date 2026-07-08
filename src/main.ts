import { InstanceBase, InstanceStatus, type SomeCompanionConfigField } from '@companion-module/base'
import type { PowerState } from './apiTypes.js'
import { emptyBarcoState, type BarcoState } from './apiTypes.js'
import { BarcoApiError, BarcoClient } from './barcoClient.js'
import { DEFAULT_CONFIG, GetConfigFields, type ModuleConfig } from './config.js'
import { UpdateVariableDefinitions, UpdateVariableValues, type VariablesSchema } from './variables.js'
import { UpgradeScripts } from './upgrades.js'
import { UpdateActions, type ActionsSchema } from './actions.js'
import { UpdateFeedbacks, type FeedbacksSchema } from './feedbacks.js'
import { UpdatePresets } from './presets.js'

export type ModuleSchema = {
	config: ModuleConfig
	secrets: undefined
	actions: ActionsSchema
	feedbacks: FeedbacksSchema
	variables: VariablesSchema
}

type CommandRunOptions = {
	label?: string
	pendingPower?: PowerState
	refreshAfter?: boolean
}

export { UpgradeScripts }

export default class ModuleInstance extends InstanceBase<ModuleSchema> {
	config!: ModuleConfig // Setup in init()
	state: BarcoState = emptyBarcoState()
	private client?: BarcoClient
	private heartbeatTimer?: ReturnType<typeof setInterval>
	private pollTimer?: ReturnType<typeof setInterval>
	private diagnosticsTimer?: ReturnType<typeof setInterval>
	private brightnessTimer?: ReturnType<typeof setTimeout>
	private absoluteBrightnessTimer?: ReturnType<typeof setTimeout>
	private pendingBrightness?: number
	private pendingAbsoluteBrightness?: number
	private wallRefreshInProgress = false
	private diagnosticsRefreshInProgress = false
	private heartbeatFailures = 0
	private presetChoiceSignature = ''
	private connectionGeneration = 0

	constructor(internal: unknown) {
		super(internal)
	}

	async init(config: ModuleConfig): Promise<void> {
		this.config = normalizeConfig(config)

		this.updateActions() // export actions
		this.updateFeedbacks() // export feedbacks
		this.updatePresets() // export Presets
		this.updateVariableDefinitions() // export variable definitions
		this.publishState()

		void this.restartConnection()
	}
	// When module gets deleted
	async destroy(): Promise<void> {
		this.stopTimers()
		this.client?.dispose()
		this.log('debug', 'destroy')
	}

	async configUpdated(config: ModuleConfig): Promise<void> {
		this.config = normalizeConfig(config)
		this.updateActions()
		this.updateFeedbacks()
		this.updatePresets()
		void this.restartConnection()
	}

	// Return config fields for web config
	getConfigFields(): SomeCompanionConfigField[] {
		return GetConfigFields()
	}

	updateActions(): void {
		UpdateActions(this)
	}

	updateFeedbacks(): void {
		UpdateFeedbacks(this)
	}

	updatePresets(): void {
		UpdatePresets(this)
	}

	updateVariableDefinitions(): void {
		UpdateVariableDefinitions(this)
	}

	async restartConnection(): Promise<void> {
		const generation = ++this.connectionGeneration
		this.stopTimers()
		this.client?.dispose()
		this.wallRefreshInProgress = false
		this.diagnosticsRefreshInProgress = false
		this.heartbeatFailures = 0
		this.state = emptyBarcoState()
		this.publishState()

		if (!this.config.host) {
			this.updateStatus(InstanceStatus.BadConfig, 'Configure a Videowall Manager host')
			return
		}

		this.log(
			'info',
			`Connecting to Barco Videowall Manager at ${this.config.protocol}://${this.config.host}:${this.config.port} (timeout ${this.config.requestTimeoutMs}ms, self-signed TLS ${this.config.allowUnauthorizedTls ? 'allowed' : 'rejected'})`,
		)

		const client = new BarcoClient({
			config: this.config,
			log: (level, message) => this.log(level, message),
			onAuthenticated: (expiresAt) => {
				if (generation !== this.connectionGeneration) return
				this.state.authenticated = true
				this.state.sessionExpiresAt = expiresAt?.toISOString()
				this.publishState()
			},
		})
		this.client = client

		this.updateStatus(InstanceStatus.Connecting, 'Connecting to Barco Videowall Manager')
		try {
			await client.authenticate()
			if (generation !== this.connectionGeneration) return
			this.markConnected()
			void this.refreshAllState().finally(() => {
				if (generation === this.connectionGeneration) this.startTimers()
			})
		} catch (error) {
			if (generation !== this.connectionGeneration) return
			this.handleError(error, 'Initial connection failed')
			this.startTimers()
		}
	}

	async refreshAllState(): Promise<void> {
		await this.refreshWallState()
		await this.refreshDiagnosticsState()
	}

	async refreshWallState(): Promise<void> {
		const client = this.client
		const generation = this.connectionGeneration
		if (!client) return
		if (this.wallRefreshInProgress) {
			this.log('debug', 'Skipping wall state refresh because the previous refresh is still running')
			return
		}

		this.wallRefreshInProgress = true

		try {
			const apiVersion = await this.refreshValue('API version', async () => client.getApiVersion())
			const vwmVersion = await this.refreshValue('VwM version', async () => client.getVwmVersion())
			const power = await this.refreshValue('wall power', async () => client.getWallPower())
			const brightness = await this.refreshValue('wall brightness', async () => client.getWallBrightness())
			const absoluteBrightness = await this.refreshValue('wall absolute brightness', async () =>
				client.getWallAbsoluteBrightness(),
			)
			const presets = await this.refreshValue('wall presets', async () => client.getWallPresets())
			const health = await this.refreshValue('wall health', async () => client.getWallHealth())
			const wallAlert = await this.refreshValue('wall alerts', async () => client.getWallAlert())
			const wallSize = await this.refreshValue('wall size', async () => client.getWallSize())
			const wallDevice = await this.refreshValue('wall device list', async () => client.getWallDevice())
			const wallName = await this.refreshValue('wall name', async () => client.getWallName())
			const osd = await this.refreshValue('wall OSD', async () => client.getWallOsd())
			const successCount = countDefined(
				apiVersion,
				vwmVersion,
				power,
				brightness,
				absoluteBrightness,
				presets,
				health,
				wallAlert,
				wallSize,
				wallDevice,
				wallName,
				osd,
			)

			if (successCount === 0) throw new BarcoApiError('All wall state refresh requests failed', { retryable: true })
			if (generation !== this.connectionGeneration) return

			this.state = {
				...this.state,
				connected: true,
				authenticated: true,
				apiVersion: apiVersion?.version ?? this.state.apiVersion,
				vwmVersion: vwmVersion?.version ?? this.state.vwmVersion,
				power: power?.power ?? this.state.power,
				brightness: brightness ?? this.state.brightness,
				absoluteBrightness: absoluteBrightness ?? this.state.absoluteBrightness,
				presets: presets?.presets ?? this.state.presets,
				health: health?.health ?? this.state.health,
				wallAlerts: wallAlert ?? this.state.wallAlerts,
				wallSize: wallSize ?? this.state.wallSize,
				wallDevices: wallDevice ?? this.state.wallDevices,
				wallName: wallName?.name.join(', ') ?? this.state.wallName,
				osdOptions: osd?.osd ?? this.state.osdOptions,
				lastRefresh: new Date().toISOString(),
			}
			if (successCount === 12) {
				this.state.lastErrorCode = undefined
				this.state.lastErrorMessage = undefined
			}
			this.clearCommandPendingIfSettled()
			this.markConnected()
			this.publishState()
		} catch (error) {
			if (generation !== this.connectionGeneration) return
			this.handleError(error, 'Wall state refresh failed')
		} finally {
			this.wallRefreshInProgress = false
		}
	}

	async refreshDiagnosticsState(): Promise<void> {
		const client = this.client
		const generation = this.connectionGeneration
		if (!client) return
		if (this.diagnosticsRefreshInProgress) {
			this.log('debug', 'Skipping diagnostics refresh because the previous refresh is still running')
			return
		}

		this.diagnosticsRefreshInProgress = true

		try {
			const wallTemperature = await this.refreshValue('device temperature', async () =>
				client.getAllDeviceTemperature(),
			)
			const deviceFanSpeed = await this.refreshValue('device fan speed', async () =>
				client.getAllDeviceFanSpeed(),
			)
			const deviceRuntime = await this.refreshValue('device runtime', async () => client.getAllDeviceRuntime())
			const deviceHealth = await this.refreshValue('device health', async () => client.getAllDeviceHealth())
			const deviceAlerts = await this.refreshValue('device alerts', async () => client.getAllDeviceAlert())
			const devicePower = await this.refreshValue('device power', async () => client.getAllDevicePower())
			const successCount = countDefined(
				wallTemperature,
				deviceFanSpeed,
				deviceRuntime,
				deviceHealth,
				deviceAlerts,
				devicePower,
			)

			if (successCount === 0) throw new BarcoApiError('All diagnostics refresh requests failed', { retryable: true })
			if (generation !== this.connectionGeneration) return

			this.state = {
				...this.state,
				wallTemperature: wallTemperature ?? this.state.wallTemperature,
				deviceFanSpeed: deviceFanSpeed ?? this.state.deviceFanSpeed,
				deviceRuntime: deviceRuntime ?? this.state.deviceRuntime,
				deviceHealth: deviceHealth ?? this.state.deviceHealth,
				deviceAlerts: deviceAlerts ?? this.state.deviceAlerts,
				devicePower: devicePower ?? this.state.devicePower,
				lastRefresh: new Date().toISOString(),
			}
			this.publishState()
		} catch (error) {
			if (generation !== this.connectionGeneration) return
			this.handleError(error, 'Diagnostics refresh failed')
		} finally {
			this.diagnosticsRefreshInProgress = false
		}
	}

	async setWallPower(power: PowerState): Promise<void> {
		await this.runCommand(async () => this.requireClient().setWallPower(power), {
			label: `Setting power ${power}`,
			pendingPower: power,
			refreshAfter: true,
		})
	}

	setWallBrightness(brightness: number): void {
		this.pendingBrightness = clamp(Math.round(brightness), 0, 100)
		if (this.brightnessTimer) clearTimeout(this.brightnessTimer)
		this.brightnessTimer = setTimeout(() => {
			const pending = this.pendingBrightness
			this.pendingBrightness = undefined
			if (pending !== undefined)
				void this.runCommand(async () => this.requireClient().setWallBrightness(pending), {
					label: `Setting brightness ${pending}%`,
					refreshAfter: true,
				})
		}, this.config.commandDebounceMs)
	}

	adjustWallBrightness(delta: number): void {
		const current = this.state.brightness?.brightness ?? 0
		this.setWallBrightness(current + delta)
	}

	setWallAbsoluteBrightness(brightness: number): void {
		const min = this.state.absoluteBrightness?.minimum ?? 0
		const max = this.state.absoluteBrightness?.maximum ?? 10000
		this.pendingAbsoluteBrightness = clamp(Math.round(brightness), min, max)
		if (this.absoluteBrightnessTimer) clearTimeout(this.absoluteBrightnessTimer)
		this.absoluteBrightnessTimer = setTimeout(() => {
			const pending = this.pendingAbsoluteBrightness
			this.pendingAbsoluteBrightness = undefined
			if (pending !== undefined)
				void this.runCommand(async () => this.requireClient().setWallAbsoluteBrightness(pending), {
					label: `Setting absolute brightness ${pending}`,
					refreshAfter: true,
				})
		}, this.config.commandDebounceMs)
	}

	adjustWallAbsoluteBrightness(delta: number): void {
		const current = this.state.absoluteBrightness?.brightness ?? this.state.absoluteBrightness?.minimum ?? 0
		this.setWallAbsoluteBrightness(current + delta)
	}

	async activateWallPreset(presetIdOrName: string): Promise<void> {
		const preset = this.state.presets.find(
			(candidate) => candidate.id === presetIdOrName || candidate.name === presetIdOrName,
		)
		if (!preset) throw new BarcoApiError(`Preset not found: ${presetIdOrName || 'none selected'}`)

		await this.runCommand(async () => this.requireClient().activateWallPreset(preset.name), {
			label: `Activating preset ${preset.name}`,
			refreshAfter: true,
		})
	}

	async setWallOsd(name: string): Promise<void> {
		await this.runCommand(async () => this.requireClient().setWallOsd(name), {
			label: `Setting OSD ${name}`,
			refreshAfter: true,
		})
		this.state.lastOsd = name
		this.publishState()
	}

	private async runCommand(
		command: () => Promise<{ actionId?: string }>,
		options: CommandRunOptions = {},
	): Promise<void> {
		this.beginCommand(options.label ?? 'Command pending', options.pendingPower)

		try {
			const response = await command()
			this.state.lastActionId = response.actionId
			this.state.lastErrorCode = undefined
			this.state.lastErrorMessage = undefined
			this.state.commandStatus = options.pendingPower
				? `Waiting for power ${options.pendingPower}`
				: `${options.label ?? 'Command'} accepted`
			this.publishState()
			if (options.refreshAfter) void this.refreshWallState()
		} catch (error) {
			this.clearCommandPending()
			this.handleError(error, 'Command failed')
		}
	}

	private startTimers(): void {
		this.stopTimers()
		this.heartbeatTimer = setInterval(() => void this.runHeartbeat(), this.config.heartbeatIntervalMs)
		this.pollTimer = setInterval(() => void this.refreshWallState(), this.config.pollIntervalMs)
		this.diagnosticsTimer = setInterval(
			() => void this.refreshDiagnosticsState(),
			this.config.diagnosticsPollIntervalMs,
		)
	}

	private stopTimers(): void {
		if (this.heartbeatTimer) clearInterval(this.heartbeatTimer)
		if (this.pollTimer) clearInterval(this.pollTimer)
		if (this.diagnosticsTimer) clearInterval(this.diagnosticsTimer)
		if (this.brightnessTimer) clearTimeout(this.brightnessTimer)
		if (this.absoluteBrightnessTimer) clearTimeout(this.absoluteBrightnessTimer)
		this.heartbeatTimer = undefined
		this.pollTimer = undefined
		this.diagnosticsTimer = undefined
		this.brightnessTimer = undefined
		this.absoluteBrightnessTimer = undefined
	}

	private async runHeartbeat(): Promise<void> {
		if (!this.client) return

		try {
			const version = await this.client.heartbeat()
			this.state.vwmVersion = version.version
			this.heartbeatFailures = 0
			this.markConnected()
			this.publishState()
		} catch (error) {
			this.heartbeatFailures++
			const message = error instanceof Error ? error.message : String(error)
			this.log('warn', `Heartbeat attempt ${this.heartbeatFailures} failed: ${message}`)

			if (this.heartbeatFailures >= 3) {
				this.client.clearSession()
				this.state.connected = false
				this.state.authenticated = false
				this.handleError(error, 'Heartbeat failed')
			}
		}
	}

	private markConnected(): void {
		this.state.connected = true
		this.state.authenticated = true
		this.heartbeatFailures = 0
		this.updateStatus(InstanceStatus.Ok)
	}

	private beginCommand(label: string, pendingPower?: PowerState): void {
		this.state.commandPending = true
		this.state.commandStatus = label
		this.state.pendingCommand = label
		this.state.pendingPower = pendingPower
		this.state.commandStartedAt = new Date().toISOString()
		this.publishState()
	}

	private clearCommandPending(): void {
		this.state.commandPending = false
		this.state.commandStatus = undefined
		this.state.pendingCommand = undefined
		this.state.pendingPower = undefined
		this.state.commandStartedAt = undefined
		this.publishState()
	}

	private clearCommandPendingIfSettled(): void {
		if (!this.state.commandPending) return
		if (this.state.pendingPower && this.state.power !== this.state.pendingPower) return

		this.clearCommandPending()
	}

	private async refreshValue<T>(label: string, refresh: () => Promise<T> | undefined): Promise<T | undefined> {
		try {
			const result = await refresh()
			return result
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error)
			const apiError = error instanceof BarcoApiError ? error : undefined
			const code = apiError?.code ?? apiError?.status
			const details = formatErrorDetails(apiError)
			this.state.lastErrorCode = code === undefined ? '' : String(code)
			this.state.lastErrorMessage = message
			this.log(
				'warn',
				details
					? `Partial refresh failed for ${label}: ${message} (${details})`
					: `Partial refresh failed for ${label}: ${message}`,
			)
			return undefined
		}
	}

	private handleError(error: unknown, context: string): void {
		const apiError = error instanceof BarcoApiError ? error : undefined
		const message = error instanceof Error ? error.message : String(error)
		const code = apiError?.code ?? apiError?.status
		const details = formatErrorDetails(apiError)
		const logMessage = details ? `${context}: ${message} (${details})` : `${context}: ${message}`

		this.state.lastErrorCode = code === undefined ? '' : String(code)
		this.state.lastErrorMessage = message
		this.publishState()

		if (apiError?.status === 401) {
			this.updateStatus(InstanceStatus.AuthenticationFailure, message)
		} else if (apiError?.status === 503) {
			this.updateStatus(InstanceStatus.ConnectionFailure, 'Barco API is not configured or unavailable')
		} else {
			this.updateStatus(InstanceStatus.ConnectionFailure, message)
		}

		this.log('error', logMessage)
	}

	private publishState(): void {
		const presetChoiceSignature = this.state.presets.map((preset) => `${preset.id}:${preset.name}`).join('|')
		if (presetChoiceSignature !== this.presetChoiceSignature) {
			this.presetChoiceSignature = presetChoiceSignature
			this.updateActions()
			this.updateFeedbacks()
		}

		UpdateVariableValues(this, this.state)
		this.checkFeedbacks(
			'connected',
			'command_pending',
			'power_transition',
			'power_state',
			'brightness_range',
			'absolute_brightness_range',
			'active_preset',
			'health_state',
			'alerts_present',
			'device_power_state',
		)
		this.updatePresets()
	}

	private requireClient(): BarcoClient {
		if (!this.client) throw new BarcoApiError('Not connected to Barco Videowall Manager')
		return this.client
	}
}

function normalizeConfig(config: ModuleConfig): ModuleConfig {
	const requestedProtocol =
		config.protocol === 'https' || config.protocol === 'http' ? config.protocol : DEFAULT_CONFIG.protocol
	const target = normalizeTarget(config.host, requestedProtocol)

	return {
		...DEFAULT_CONFIG,
		...config,
		protocol: target.protocol,
		host: target.host,
		port: clamp(target.port, 1, 65535),
		allowUnauthorizedTls: config.allowUnauthorizedTls ?? DEFAULT_CONFIG.allowUnauthorizedTls,
		heartbeatIntervalMs: clamp(config.heartbeatIntervalMs ?? DEFAULT_CONFIG.heartbeatIntervalMs, 5000, 60000),
		pollIntervalMs: clamp(config.pollIntervalMs ?? DEFAULT_CONFIG.pollIntervalMs, 10000, 120000),
		diagnosticsPollIntervalMs: clamp(
			config.diagnosticsPollIntervalMs ?? DEFAULT_CONFIG.diagnosticsPollIntervalMs,
			60000,
			300000,
		),
		commandDebounceMs: clamp(config.commandDebounceMs ?? DEFAULT_CONFIG.commandDebounceMs, 0, 5000),
		requestTimeoutMs: clamp(config.requestTimeoutMs ?? DEFAULT_CONFIG.requestTimeoutMs, 15000, 60000),
	}
}

function clamp(value: number, minimum: number, maximum: number): number {
	return Math.min(maximum, Math.max(minimum, value))
}

function normalizeTarget(
	hostInput: string,
	protocolInput: 'http' | 'https',
): { protocol: 'http' | 'https'; host: string; port: number } {
	const rawHost = String(hostInput ?? '').trim()
	if (!rawHost) return { protocol: protocolInput, host: '', port: defaultPort(protocolInput) }

	const urlText = rawHost.includes('://') ? rawHost : `${protocolInput}://${rawHost}`

	try {
		const url = new URL(urlText)
		const protocol = url.protocol === 'https:' ? 'https' : 'http'
		return {
			protocol,
			host: url.hostname,
			port: url.port ? Number(url.port) : defaultPort(protocol),
		}
	} catch {
		return {
			protocol: protocolInput,
			host:
				rawHost
					.replace(/^https?:\/\//i, '')
					.split('/')[0]
					?.split(':')[0] ?? rawHost,
			port: defaultPort(protocolInput),
		}
	}
}

function defaultPort(protocol: 'http' | 'https'): number {
	return protocol === 'https' ? 443 : 80
}

function countDefined(...values: unknown[]): number {
	return values.filter((value) => value !== undefined).length
}

function formatErrorDetails(error: BarcoApiError | undefined): string {
	if (!error) return ''

	return [
		error.method ? `method=${error.method}` : undefined,
		error.url ? `url=${error.url}` : undefined,
		error.status === undefined ? undefined : `httpStatus=${error.status}`,
		error.code === undefined ? undefined : `apiCode=${error.code}`,
		error.reason ? `reason=${error.reason}` : undefined,
		error.causeCode ? `causeCode=${error.causeCode}` : undefined,
		error.causeMessage ? `cause=${error.causeMessage}` : undefined,
	]
		.filter(Boolean)
		.join(', ')
}
