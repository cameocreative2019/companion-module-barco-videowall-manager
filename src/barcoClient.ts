import type { ModuleConfig } from './config.js'
import type {
	ActionResponse,
	AllDeviceAlertResponse,
	AllDeviceFanSpeedResponse,
	AllDeviceHealthResponse,
	AllDevicePowerResponse,
	AllDeviceRuntimeResponse,
	AuthResponse,
	BarcoErrorBody,
	BrightnessResponse,
	DeviceAlertResponse,
	DeviceFanSpeedResponse,
	DeviceHealthResponse,
	DeviceRuntimeResponse,
	DeviceTemperatureResponse,
	PowerState,
	VersionResponse,
	WallAlertResponse,
	WallDeviceResponse,
	WallHealthResponse,
	WallNameResponse,
	WallOsdResponse,
	WallPowerResponse,
	WallPresetsResponse,
	WallSizeResponse,
	WallTemperatureResponse,
} from './apiTypes.js'

type LogLevel = 'debug' | 'info' | 'warn' | 'error'
type LogRecord = Record<string, unknown>

export class BarcoApiError extends Error {
	readonly status?: number
	readonly code?: number
	readonly reason?: string
	readonly method?: string
	readonly url?: string
	readonly causeCode?: string
	readonly causeMessage?: string
	readonly retryable: boolean

	constructor(
		message: string,
		options: {
			status?: number
			code?: number
			reason?: string
			method?: string
			url?: string
			causeCode?: string
			causeMessage?: string
			retryable?: boolean
		} = {},
	) {
		super(message)
		this.name = 'BarcoApiError'
		this.status = options.status
		this.code = options.code
		this.reason = options.reason
		this.method = options.method
		this.url = options.url
		this.causeCode = options.causeCode
		this.causeMessage = options.causeMessage
		this.retryable = options.retryable ?? false
	}
}

type ClientOptions = {
	config: ModuleConfig
	log: (level: LogLevel, message: string) => void
	onAuthenticated?: (expiresAt?: Date) => void
}

type RequestOptions = {
	method?: 'GET' | 'POST'
	body?: unknown
	authenticated?: boolean
	retryOnUnauthorized?: boolean
	queued?: boolean
}

export class BarcoClient {
	private config: ModuleConfig
	private readonly log: (level: LogLevel, message: string) => void
	private readonly onAuthenticated?: (expiresAt?: Date) => void
	private cookie?: string
	private authExpiresAt?: Date
	private authPromise?: Promise<void>
	private queueTail = Promise.resolve()
	private disposed = false

	constructor(options: ClientOptions) {
		this.config = options.config
		this.log = options.log
		this.onAuthenticated = options.onAuthenticated
	}

	updateConfig(config: ModuleConfig): void {
		this.config = config
		this.clearSession()
	}

	dispose(): void {
		this.disposed = true
		this.clearSession()
	}

	clearSession(): void {
		this.cookie = undefined
		this.authExpiresAt = undefined
		this.authPromise = undefined
	}

	getSessionExpiresAt(): Date | undefined {
		return this.authExpiresAt
	}

	async authenticate(): Promise<void> {
		if (this.authPromise) return this.authPromise

		this.authPromise = this.authenticateWithBackoff()
		try {
			await this.authPromise
		} finally {
			this.authPromise = undefined
		}
	}

	async heartbeat(): Promise<VersionResponse> {
		return this.getVwmVersion()
	}

	async getApiVersion(): Promise<VersionResponse> {
		return this.request<VersionResponse>('/api/version')
	}

	async getVwmVersion(): Promise<VersionResponse> {
		return this.request<VersionResponse>('/api/v1/version')
	}

	async getWallBrightness(): Promise<BrightnessResponse> {
		return this.request<BrightnessResponse>('/api/v1/wall/brightness')
	}

	async setWallBrightness(brightness: number): Promise<ActionResponse> {
		return this.postQueued<ActionResponse>('/api/v1/wall/brightness', { brightness })
	}

	async getWallAbsoluteBrightness(): Promise<BrightnessResponse> {
		return this.request<BrightnessResponse>('/api/v1/wall/absoluteBrightness')
	}

	async setWallAbsoluteBrightness(brightness: number): Promise<ActionResponse> {
		return this.postQueued<ActionResponse>('/api/v1/wall/absoluteBrightness', { brightness })
	}

	async getWallPower(): Promise<WallPowerResponse> {
		return this.request<WallPowerResponse>('/api/v1/wall/power')
	}

	async setWallPower(power: PowerState): Promise<ActionResponse> {
		return this.postQueued<ActionResponse>('/api/v1/wall/power', { power })
	}

	async getWallPresets(): Promise<WallPresetsResponse> {
		return this.request<WallPresetsResponse>('/api/v1/wall/presets')
	}

	async activateWallPreset(name: string): Promise<ActionResponse> {
		return this.postQueued<ActionResponse>('/api/v1/wall/preset', { name })
	}

	async getWallTemperature(): Promise<WallTemperatureResponse> {
		return this.request<WallTemperatureResponse>('/api/v1/wall/temperature')
	}

	async getWallAlert(): Promise<WallAlertResponse> {
		return this.request<WallAlertResponse>('/api/v1/wall/alert')
	}

	async getWallSize(): Promise<WallSizeResponse> {
		return this.request<WallSizeResponse>('/api/v1/wall/size')
	}

	async getWallDevice(): Promise<WallDeviceResponse> {
		return this.request<WallDeviceResponse>('/api/v1/wall/device')
	}

	async getWallHealth(): Promise<WallHealthResponse> {
		return this.request<WallHealthResponse>('/api/v1/wall/health')
	}

	async getWallOsd(): Promise<WallOsdResponse> {
		return this.request<WallOsdResponse>('/api/v1/wall/osd')
	}

	async setWallOsd(name: string): Promise<ActionResponse> {
		return this.postQueued<ActionResponse>('/api/v1/wall/osd', { name })
	}

	async getWallName(): Promise<WallNameResponse> {
		return this.request<WallNameResponse>('/api/v1/wall/name')
	}

	async getAllDeviceTemperature(): Promise<WallTemperatureResponse> {
		return this.request<WallTemperatureResponse>('/api/v1/device/temperature')
	}

	async getDeviceTemperature(deviceId: string): Promise<DeviceTemperatureResponse> {
		return this.request<DeviceTemperatureResponse>(`/api/v1/device/${encodeURIComponent(deviceId)}/temperature`)
	}

	async getAllDeviceFanSpeed(): Promise<AllDeviceFanSpeedResponse> {
		return this.request<AllDeviceFanSpeedResponse>('/api/v1/device/fanSpeed')
	}

	async getDeviceFanSpeed(deviceId: string): Promise<DeviceFanSpeedResponse> {
		return this.request<DeviceFanSpeedResponse>(`/api/v1/device/${encodeURIComponent(deviceId)}/fanSpeed`)
	}

	async getAllDeviceRuntime(): Promise<AllDeviceRuntimeResponse> {
		return this.request<AllDeviceRuntimeResponse>('/api/v1/device/runtime')
	}

	async getDeviceRuntime(deviceId: string): Promise<DeviceRuntimeResponse> {
		return this.request<DeviceRuntimeResponse>(`/api/v1/device/${encodeURIComponent(deviceId)}/runtime`)
	}

	async getAllDeviceHealth(): Promise<AllDeviceHealthResponse> {
		return this.request<AllDeviceHealthResponse>('/api/v1/device/health')
	}

	async getDeviceHealth(deviceId: string): Promise<DeviceHealthResponse> {
		return this.request<DeviceHealthResponse>(`/api/v1/device/${encodeURIComponent(deviceId)}/health`)
	}

	async getAllDeviceAlert(): Promise<AllDeviceAlertResponse> {
		return this.request<AllDeviceAlertResponse>('/api/v1/device/alert')
	}

	async getDeviceAlert(deviceId: string): Promise<DeviceAlertResponse> {
		return this.request<DeviceAlertResponse>(`/api/v1/device/${encodeURIComponent(deviceId)}/alert`)
	}

	async getAllDevicePower(): Promise<AllDevicePowerResponse> {
		return this.request<AllDevicePowerResponse>('/api/v1/device/power')
	}

	private async authenticateWithBackoff(): Promise<void> {
		let delayMs = 500
		let lastError: unknown

		for (let attempt = 1; attempt <= 3; attempt++) {
			try {
				this.log('debug', `Authentication attempt ${attempt} to ${this.baseUrl()}`)
				await this.authenticateOnce()
				return
			} catch (error) {
				lastError = error
				if (attempt < 3) {
					this.log(
						'warn',
						`Authentication attempt ${attempt} failed: ${formatErrorForLog(error)}; retrying in ${delayMs}ms`,
					)
					await this.delay(delayMs)
					delayMs *= 2
				}
			}
		}

		throw normalizeError(lastError)
	}

	private async authenticateOnce(): Promise<void> {
		const response = await this.fetchWithTimeout('/api/v1/auth/key', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ type: 'REST', key: this.config.securityKey ?? '' }),
		})

		const payload = await this.readJson<AuthResponse & BarcoErrorBody>(response)
		if (!response.ok) throw this.toApiError(response, payload)

		const setCookie = response.headers.get('set-cookie')
		const cookie = extractSidCookie(setCookie)
		if (!cookie)
			throw new BarcoApiError('Authentication succeeded but no sid cookie was returned', { status: response.status })

		this.cookie = cookie
		this.authExpiresAt = new Date(Date.now() + Math.max(0, payload.expiresIn - 30) * 1000)
		this.onAuthenticated?.(this.authExpiresAt)
		this.log('debug', `Authenticated with Barco API; session expires at ${this.authExpiresAt.toISOString()}`)
	}

	private async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
		if (this.disposed) throw new BarcoApiError('Client is disposed')

		if (options.authenticated !== false) await this.ensureAuthenticated()

		try {
			return await this.requestOnce<T>(path, options)
		} catch (error) {
			const apiError = normalizeError(error)
			if (apiError.status === 401 && options.retryOnUnauthorized !== false && options.authenticated !== false) {
				this.clearSession()
				await this.authenticate()
				return this.requestOnce<T>(path, { ...options, retryOnUnauthorized: false })
			}

			throw apiError
		}
	}

	private async requestOnce<T>(path: string, options: RequestOptions): Promise<T> {
		const method = options.method ?? 'GET'
		const headers: Record<string, string> = { Accept: 'application/json' }
		let body: string | undefined

		if (this.cookie) headers.Cookie = this.cookie
		if (options.body !== undefined) {
			headers['Content-Type'] = 'application/json'
			body = JSON.stringify(options.body)
		}

		if (this.config.verboseLogging) this.log('debug', `${method} ${path}`)

		const response = await this.fetchWithTimeout(path, { method, headers, body })
		if (this.config.verboseLogging) this.log('debug', `${method} ${path} -> HTTP ${response.status}`)
		const payload = await this.readJson<T & BarcoErrorBody>(response)

		if (!response.ok || payload.error) throw this.toApiError(response, payload)
		if (this.config.verboseLogging) this.log('info', `${method} ${path} response: ${formatPayloadForLog(payload)}`)

		return payload
	}

	private async postQueued<T>(path: string, body: unknown): Promise<T> {
		const run = async (): Promise<T> => this.request<T>(path, { method: 'POST', body, queued: true })
		const queued = this.queueTail.then(run, run)
		this.queueTail = queued.then(
			() => undefined,
			() => undefined,
		)
		return queued
	}

	private async ensureAuthenticated(): Promise<void> {
		if (!this.cookie || !this.authExpiresAt || this.authExpiresAt.getTime() <= Date.now()) await this.authenticate()
	}

	private async fetchWithTimeout(path: string, init: RequestInit): Promise<Response> {
		const controller = new AbortController()
		const timeout = setTimeout(() => controller.abort(), this.config.requestTimeoutMs)
		const method = init.method ?? 'GET'
		const url = this.url(path)
		const previousTlsRejectUnauthorized = process.env.NODE_TLS_REJECT_UNAUTHORIZED

		try {
			if (this.config.allowUnauthorizedTls) process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'
			return await fetch(url, { ...init, signal: controller.signal })
		} catch (error) {
			if (error instanceof DOMException && error.name === 'AbortError') {
				throw new BarcoApiError(`${method} ${url} timed out after ${this.config.requestTimeoutMs}ms`, {
					method,
					url,
					retryable: true,
				})
			}

			const cause = extractNetworkCause(error)
			throw new BarcoApiError(`${method} ${url} failed: ${cause.message}`, {
				method,
				url,
				causeCode: cause.code,
				causeMessage: cause.message,
				retryable: true,
			})
		} finally {
			if (this.config.allowUnauthorizedTls) restoreTlsRejectUnauthorized(previousTlsRejectUnauthorized)
			clearTimeout(timeout)
		}
	}

	private async readJson<T>(response: Response): Promise<T> {
		const text = await response.text()
		if (!text) return {} as T

		try {
			return JSON.parse(text) as T
		} catch {
			throw new BarcoApiError(`Barco API returned invalid JSON from ${response.url}`, { status: response.status })
		}
	}

	private toApiError(response: Response, payload: BarcoErrorBody): BarcoApiError {
		const detail = payload.error
		const first = detail?.errors?.[0]
		const message = detail?.message || response.statusText || `HTTP ${response.status}`
		return new BarcoApiError(message, {
			status: response.status,
			code: detail?.code,
			reason: first?.reason,
			retryable: response.status >= 500 || response.status === 401,
		})
	}

	private url(path: string): string {
		return `${this.baseUrl()}${path}`
	}

	private baseUrl(): string {
		return `${this.config.protocol}://${this.config.host}:${this.config.port}`
	}

	private async delay(delayMs: number): Promise<void> {
		return new Promise((resolve) => setTimeout(resolve, delayMs))
	}
}

function restoreTlsRejectUnauthorized(previousValue: string | undefined): void {
	if (previousValue === undefined) {
		delete process.env.NODE_TLS_REJECT_UNAUTHORIZED
	} else {
		process.env.NODE_TLS_REJECT_UNAUTHORIZED = previousValue
	}
}

function extractSidCookie(setCookie: string | null): string | undefined {
	if (!setCookie) return undefined
	const sid = setCookie
		.split(';')
		.map((part) => part.trim())
		.find((part) => part.startsWith('sid='))

	return sid
}

function normalizeError(error: unknown): BarcoApiError {
	if (error instanceof BarcoApiError) return error
	return new BarcoApiError(error instanceof Error ? error.message : 'Unknown Barco API error')
}

function formatPayloadForLog(payload: unknown): string {
	if (!isRecord(payload)) return JSON.stringify(payload)

	const summary: LogRecord = {}
	for (const [key, value] of Object.entries(payload)) {
		if (Array.isArray(value)) {
			summary[key] = summarizeArray(key, value)
		} else if (isRecord(value)) {
			summary[key] = summarizeObject(value)
		} else {
			summary[key] = value
		}
	}

	return JSON.stringify(summary)
}

function summarizeArray(key: string, values: unknown[]): unknown {
	if (values.length === 0) return { count: 0 }
	if (values.every((value) => ['string', 'number', 'boolean'].includes(typeof value))) {
		return values.length <= 20 ? values : { count: values.length, sample: values.slice(0, 10) }
	}

	if (key === 'presets') {
		return {
			count: values.length,
			active: values.filter(isRecord).find((preset) => preset.active === true)?.name,
			names: values.filter(isRecord).map((preset) => preset.name),
		}
	}

	return { count: values.length }
}

function summarizeObject(value: LogRecord): LogRecord {
	const summary: LogRecord = {}
	for (const [key, nestedValue] of Object.entries(value)) {
		if (Array.isArray(nestedValue)) {
			summary[key] = { count: nestedValue.length }
		} else if (!isRecord(nestedValue)) {
			summary[key] = nestedValue
		}
	}

	return summary
}

function isRecord(value: unknown): value is LogRecord {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function formatErrorForLog(error: unknown): string {
	if (error instanceof BarcoApiError) {
		const details = [
			error.message,
			error.status === undefined ? undefined : `status=${error.status}`,
			error.code === undefined ? undefined : `apiCode=${error.code}`,
			error.reason ? `reason=${error.reason}` : undefined,
			error.causeCode ? `causeCode=${error.causeCode}` : undefined,
		]
		return details.filter(Boolean).join(' ')
	}

	return error instanceof Error ? error.message : String(error)
}

function extractNetworkCause(error: unknown): { code?: string; message: string } {
	const causes = collectErrorChain(error)
	const coded = causes.find((cause) => typeof cause.code === 'string')
	const deepest = causes.at(-1)
	const message =
		coded?.message ?? deepest?.message ?? (error instanceof Error ? error.message : 'Network request failed')

	return {
		code: typeof coded?.code === 'string' ? coded.code : undefined,
		message,
	}
}

function collectErrorChain(error: unknown): Array<{ code?: unknown; message?: string; cause?: unknown }> {
	const chain: Array<{ code?: unknown; message?: string; cause?: unknown }> = []
	let current = error

	while (current && typeof current === 'object') {
		const entry = current as { code?: unknown; message?: string; cause?: unknown }
		chain.push(entry)
		current = entry.cause
	}

	return chain
}
