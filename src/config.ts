import { Regex, type SomeCompanionConfigField } from '@companion-module/base'

export type ModuleConfig = {
	protocol: 'http' | 'https'
	host: string
	port: number
	securityKey: string
	allowUnauthorizedTls: boolean
	heartbeatIntervalMs: number
	pollIntervalMs: number
	diagnosticsPollIntervalMs: number
	commandDebounceMs: number
	requestTimeoutMs: number
	verboseLogging: boolean
}

export const DEFAULT_CONFIG: ModuleConfig = {
	protocol: 'http',
	host: '',
	port: 80,
	securityKey: '',
	allowUnauthorizedTls: false,
	heartbeatIntervalMs: 5000,
	pollIntervalMs: 10000,
	diagnosticsPollIntervalMs: 60000,
	commandDebounceMs: 100,
	requestTimeoutMs: 15000,
	verboseLogging: false,
}

export function GetConfigFields(): SomeCompanionConfigField[] {
	return [
		{
			type: 'dropdown',
			id: 'protocol',
			label: 'Protocol',
			width: 4,
			default: DEFAULT_CONFIG.protocol,
			choices: [
				{ id: 'http', label: 'HTTP' },
				{ id: 'https', label: 'HTTPS' },
			],
		},
		{
			type: 'textinput',
			id: 'host',
			label: 'Videowall Manager Host/IP',
			width: 8,
			regex: Regex.HOSTNAME,
		},
		{
			type: 'textinput',
			id: 'securityKey',
			label: 'Security Key',
			width: 8,
			default: DEFAULT_CONFIG.securityKey,
		},
		{
			type: 'checkbox',
			id: 'allowUnauthorizedTls',
			label: 'Allow Self-Signed HTTPS Certificate',
			width: 4,
			default: DEFAULT_CONFIG.allowUnauthorizedTls,
		},
		{
			type: 'checkbox',
			id: 'verboseLogging',
			label: 'Enable Verbose Logging',
			width: 4,
			default: DEFAULT_CONFIG.verboseLogging,
		},
		{
			type: 'number',
			id: 'heartbeatIntervalMs',
			label: 'Heartbeat Interval (ms)',
			width: 4,
			min: 5000,
			max: 60000,
			default: DEFAULT_CONFIG.heartbeatIntervalMs,
		},
		{
			type: 'number',
			id: 'pollIntervalMs',
			label: 'Wall State Poll Interval (ms)',
			width: 4,
			min: 10000,
			max: 120000,
			default: DEFAULT_CONFIG.pollIntervalMs,
		},
		{
			type: 'number',
			id: 'diagnosticsPollIntervalMs',
			label: 'Diagnostics Poll Interval (ms)',
			width: 4,
			min: 60000,
			max: 300000,
			default: DEFAULT_CONFIG.diagnosticsPollIntervalMs,
		},
		{
			type: 'number',
			id: 'commandDebounceMs',
			label: 'Brightness Command Debounce (ms)',
			width: 4,
			min: 0,
			max: 5000,
			default: DEFAULT_CONFIG.commandDebounceMs,
		},
		{
			type: 'number',
			id: 'requestTimeoutMs',
			label: 'Request Timeout (ms)',
			width: 4,
			min: 15000,
			max: 60000,
			default: DEFAULT_CONFIG.requestTimeoutMs,
		},
	]
}
