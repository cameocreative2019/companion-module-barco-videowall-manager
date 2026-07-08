import type ModuleInstance from './main.js'
import type { PowerState, SeverityState } from './apiTypes.js'

export type FeedbacksSchema = {
	connected: {
		type: 'boolean'
		options: Record<string, never>
	}
	command_pending: {
		type: 'boolean'
		options: Record<string, never>
	}
	power_transition: {
		type: 'boolean'
		options: {
			power: PowerState
		}
	}
	power_state: {
		type: 'boolean'
		options: {
			power: PowerState
		}
	}
	brightness_range: {
		type: 'boolean'
		options: {
			minimum: number
			maximum: number
		}
	}
	absolute_brightness_range: {
		type: 'boolean'
		options: {
			minimum: number
			maximum: number
		}
	}
	active_preset: {
		type: 'boolean'
		options: {
			presetId: string
			name?: string
		}
	}
	health_state: {
		type: 'boolean'
		options: {
			health: SeverityState
		}
	}
	alerts_present: {
		type: 'boolean'
		options: Record<string, never>
	}
	device_power_state: {
		type: 'boolean'
		options: {
			power: PowerState
		}
	}
}

export function UpdateFeedbacks(self: ModuleInstance): void {
	self.setFeedbackDefinitions({
		connected: {
			name: 'Connected',
			type: 'boolean',
			defaultStyle: {
				bgcolor: 0x00aa00,
				color: 0xffffff,
			},
			options: [],
			callback: () => self.state.connected,
		},
		command_pending: {
			name: 'Command Pending',
			type: 'boolean',
			defaultStyle: {
				bgcolor: 0xffcc00,
				color: 0x000000,
				text: 'WAIT',
			},
			options: [],
			callback: () => self.state.commandPending,
		},
		power_transition: {
			name: 'Power Transition Pending',
			type: 'boolean',
			defaultStyle: {
				bgcolor: 0xffcc00,
				color: 0x000000,
				text: 'WAIT',
			},
			options: [powerDropdown()],
			callback: (feedback) => self.state.commandPending && self.state.pendingPower === feedback.options.power,
		},
		power_state: {
			name: 'Wall Power State',
			type: 'boolean',
			defaultStyle: {
				bgcolor: 0x00aa00,
				color: 0xffffff,
			},
			options: [powerDropdown()],
			callback: (feedback) => self.state.power === feedback.options.power,
		},
		brightness_range: {
			name: 'Brightness In Range (%)',
			type: 'boolean',
			defaultStyle: {
				bgcolor: 0x005bbb,
				color: 0xffffff,
			},
			options: rangeOptions(0, 100),
			callback: (feedback) =>
				isInRange(self.state.brightness?.brightness, feedback.options.minimum, feedback.options.maximum),
		},
		absolute_brightness_range: {
			name: 'Absolute Brightness In Range',
			type: 'boolean',
			defaultStyle: {
				bgcolor: 0x005bbb,
				color: 0xffffff,
			},
			options: rangeOptions(0, 10000),
			callback: (feedback) =>
				isInRange(self.state.absoluteBrightness?.brightness, feedback.options.minimum, feedback.options.maximum),
		},
		active_preset: {
			name: 'Preset Active',
			type: 'boolean',
			defaultStyle: {
				bgcolor: 0x00aa00,
				color: 0xffffff,
			},
			options: [
				{
					id: 'presetId',
					type: 'dropdown',
					label: 'Preset',
					default: self.state.presets[0]?.id ?? '',
					choices: presetChoices(self),
				},
			],
			callback: (feedback) => {
				const presetId = feedback.options.presetId
				if (presetId) return self.state.presets.some((preset) => preset.active && preset.id === presetId)

				return self.state.presets.some((preset) => preset.active && preset.name === feedback.options.name)
			},
		},
		health_state: {
			name: 'Wall Health State',
			type: 'boolean',
			defaultStyle: {
				bgcolor: 0xffaa00,
				color: 0x000000,
			},
			options: [severityDropdown()],
			callback: (feedback) => self.state.health === feedback.options.health,
		},
		alerts_present: {
			name: 'Alerts Present',
			type: 'boolean',
			defaultStyle: {
				bgcolor: 0xff0000,
				color: 0xffffff,
			},
			options: [],
			callback: () => countAlerts(self) > 0,
		},
		device_power_state: {
			name: 'Any Device Power State',
			type: 'boolean',
			defaultStyle: {
				bgcolor: 0x00aa00,
				color: 0xffffff,
			},
			options: [powerDropdown()],
			callback: (feedback) =>
				[...(self.state.devicePower?.processors ?? []), ...(self.state.devicePower?.displays ?? [])].some(
					(device) => device.power === feedback.options.power,
				),
		},
	})
}

function powerDropdown() {
	return {
		id: 'power' as const,
		type: 'dropdown' as const,
		label: 'Power State',
		default: 'on',
		choices: [
			{ id: 'on', label: 'On' },
			{ id: 'idle', label: 'Idle' },
			{ id: 'standby', label: 'Standby' },
		],
	}
}

function severityDropdown() {
	return {
		id: 'health' as const,
		type: 'dropdown' as const,
		label: 'Health',
		default: 'ok',
		choices: [
			{ id: 'ok', label: 'OK' },
			{ id: 'warning', label: 'Warning' },
			{ id: 'error', label: 'Error' },
		],
	}
}

function presetChoices(self: ModuleInstance) {
	if (self.state.presets.length === 0) return [{ id: '', label: 'No presets detected' }]

	return self.state.presets.map((preset, index) => ({
		id: preset.id,
		label: `${index + 1}. ${preset.name}`,
	}))
}

function rangeOptions(defaultMinimum: number, defaultMaximum: number) {
	return [
		{
			id: 'minimum' as const,
			type: 'number' as const,
			label: 'Minimum',
			default: defaultMinimum,
			min: 0,
			max: 100000,
		},
		{
			id: 'maximum' as const,
			type: 'number' as const,
			label: 'Maximum',
			default: defaultMaximum,
			min: 0,
			max: 100000,
		},
	]
}

function isInRange(value: number | null | undefined, minimum: number, maximum: number): boolean {
	return value !== null && value !== undefined && value >= minimum && value <= maximum
}

function countAlerts(self: ModuleInstance): number {
	const alertItems = [
		...(self.state.wallAlerts?.processors ?? []),
		...(self.state.wallAlerts?.displays ?? []),
		...(self.state.deviceAlerts?.processors ?? []),
		...(self.state.deviceAlerts?.displays ?? []),
	]

	return alertItems.reduce((count, item) => {
		if (Array.isArray(item.alerts)) return count + item.alerts.length
		return item.alerts && (item.alerts.code || item.alerts.type) ? count + 1 : count
	}, 0)
}
