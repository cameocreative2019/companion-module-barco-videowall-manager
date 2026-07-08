import type ModuleInstance from './main.js'
import type { PowerState } from './apiTypes.js'

export type ActionsSchema = {
	set_power: {
		options: {
			power: PowerState
		}
	}
	set_brightness: {
		options: {
			brightness: number
		}
	}
	adjust_brightness: {
		options: {
			amount: number
		}
	}
	set_absolute_brightness: {
		options: {
			brightness: number
		}
	}
	adjust_absolute_brightness: {
		options: {
			amount: number
		}
	}
	activate_preset: {
		options: {
			presetId: string
			name?: string
		}
	}
	set_osd: {
		options: {
			name: string
		}
	}
	refresh_all: { options: Record<string, never> }
	refresh_diagnostics: { options: Record<string, never> }
	reconnect: { options: Record<string, never> }
}

export function UpdateActions(self: ModuleInstance): void {
	self.setActionDefinitions({
		set_power: {
			name: 'Set Wall Power',
			options: [
				{
					id: 'power',
					type: 'dropdown',
					label: 'Power State',
					default: 'on',
					choices: [
						{ id: 'on', label: 'On' },
						{ id: 'idle', label: 'Idle' },
						{ id: 'standby', label: 'Standby' },
					],
				},
			],
			callback: async (event) => {
				await self.setWallPower(event.options.power)
			},
		},
		set_brightness: {
			name: 'Set Wall Brightness (%)',
			options: [
				{
					id: 'brightness',
					type: 'number',
					label: 'Brightness',
					default: 50,
					min: 0,
					max: 100,
					clampValues: true,
				},
			],
			callback: async (event) => {
				self.setWallBrightness(event.options.brightness)
			},
		},
		adjust_brightness: {
			name: 'Adjust Wall Brightness (%)',
			options: [
				{
					id: 'amount',
					type: 'number',
					label: 'Amount',
					default: 5,
					min: -100,
					max: 100,
				},
			],
			callback: async (event) => {
				self.adjustWallBrightness(event.options.amount)
			},
		},
		set_absolute_brightness: {
			name: 'Set Absolute Wall Brightness',
			options: [
				{
					id: 'brightness',
					type: 'number',
					label: 'Brightness',
					default: 100,
					min: 0,
					max: 10000,
					clampValues: true,
				},
			],
			callback: async (event) => {
				self.setWallAbsoluteBrightness(event.options.brightness)
			},
		},
		adjust_absolute_brightness: {
			name: 'Adjust Absolute Wall Brightness',
			options: [
				{
					id: 'amount',
					type: 'number',
					label: 'Amount',
					default: 10,
					min: -10000,
					max: 10000,
				},
			],
			callback: async (event) => {
				self.adjustWallAbsoluteBrightness(event.options.amount)
			},
		},
		activate_preset: {
			name: 'Activate Wall Preset',
			options: [
				{
					id: 'presetId',
					type: 'dropdown',
					label: 'Preset',
					default: self.state.presets[0]?.id ?? '',
					choices: presetChoices(self),
				},
			],
			callback: async (event) => {
				await self.activateWallPreset(event.options.presetId || event.options.name || '')
			},
		},
		set_osd: {
			name: 'Set Wall OSD',
			options: [
				{
					id: 'name',
					type: 'textinput',
					label: 'OSD Name',
					default: 'Off',
				},
			],
			callback: async (event) => {
				await self.setWallOsd(event.options.name)
			},
		},
		refresh_all: {
			name: 'Refresh All State',
			options: [],
			callback: async () => {
				await self.refreshAllState()
			},
		},
		refresh_diagnostics: {
			name: 'Refresh Diagnostics',
			options: [],
			callback: async () => {
				await self.refreshDiagnosticsState()
			},
		},
		reconnect: {
			name: 'Reconnect / Re-authenticate',
			options: [],
			callback: async () => {
				await self.restartConnection()
			},
		},
	})
}

function presetChoices(self: ModuleInstance) {
	if (self.state.presets.length === 0) return [{ id: '', label: 'No presets detected' }]

	return self.state.presets.map((preset, index) => ({
		id: preset.id,
		label: `${index + 1}. ${preset.name}`,
	}))
}
