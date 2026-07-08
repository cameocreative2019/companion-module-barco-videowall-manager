import type { ModuleSchema } from './main.js'
import type ModuleInstance from './main.js'
import type {
	CompanionButtonStepActions,
	CompanionPresetDefinitions,
	CompanionPresetFeedback,
	CompanionPresetSection,
} from '@companion-module/base'
import type { ActionsSchema } from './actions.js'
import type { FeedbacksSchema } from './feedbacks.js'

export function UpdatePresets(self: ModuleInstance): void {
	const structure: CompanionPresetSection[] = [
		{
			id: 'wall-control',
			name: 'Wall Control',
			definitions: [
				{
					id: 'power',
					name: 'Power',
					description: 'Wall power controls',
					type: 'simple',
					presets: ['power_on', 'power_idle', 'power_standby'],
				},
				{
					id: 'brightness',
					name: 'Brightness',
					description: 'Common wall brightness levels',
					type: 'simple',
					presets: ['brightness_25', 'brightness_50', 'brightness_75', 'brightness_100'],
				},
				{
					id: 'maintenance',
					name: 'Maintenance',
					description: 'Refresh and reconnect controls',
					type: 'simple',
					presets: ['refresh_all', 'refresh_diagnostics', 'reconnect', 'osd_off'],
				},
			],
		},
		{
			id: 'wall-presets',
			name: 'Wall Presets',
			definitions: [
				{
					id: 'dynamic-presets',
					name: 'Detected Presets',
					description: 'Presets reported by the Barco Videowall Manager',
					type: 'simple',
					presets: self.state.presets.map((preset) => presetButtonId(preset.id)),
				},
			],
		},
	]

	const presets: CompanionPresetDefinitions<ModuleSchema> = {}

	Object.assign(presets, {
		power_on: powerPreset('Power On', 'ON', 'on', 0x006837),
		power_idle: powerPreset('Power Idle', 'IDLE', 'idle', 0xc77d00),
		power_standby: powerPreset('Power Standby', 'STBY', 'standby', 0x7a0019),
		brightness_25: brightnessPreset('Brightness 25%', '25%', 25),
		brightness_50: brightnessPreset('Brightness 50%', '50%', 50),
		brightness_75: brightnessPreset('Brightness 75%', '75%', 75),
		brightness_100: brightnessPreset('Brightness 100%', '100%', 100),
		refresh_all: commandPreset('Refresh All State', 'REFRESH', 'refresh_all', 0x184e77),
		refresh_diagnostics: commandPreset('Refresh Diagnostics', 'DIAG', 'refresh_diagnostics', 0x184e77),
		reconnect: commandPreset('Reconnect', 'RECONN', 'reconnect', 0x3d405b),
		osd_off: osdPreset('OSD Off', 'OSD OFF', 'Off'),
	})

	for (const preset of self.state.presets) {
		presets[presetButtonId(preset.id)] = {
			type: 'simple',
			name: preset.name,
			style: buttonStyle(preset.name, 0xffffff, 0x202020),
			steps: [actionStep('activate_preset', { presetId: preset.id })],
			feedbacks: [feedback('active_preset', { presetId: preset.id }, { bgcolor: 0x00aa00, color: 0xffffff })],
		}
	}

	self.setPresetDefinitions(structure, presets)
}

function powerPreset(name: string, text: string, power: string, bgcolor: number) {
	return {
		type: 'simple' as const,
		name,
		style: buttonStyle(text, 0xffffff, bgcolor),
		steps: [actionStep('set_power', { power })],
		feedbacks: [
			feedback('power_state', { power }, { bgcolor, color: 0xffffff }),
			feedback('power_transition', { power }, { bgcolor: 0xffcc00, color: 0x000000, text: 'WAIT' }),
		],
	}
}

function brightnessPreset(name: string, text: string, brightness: number) {
	return {
		type: 'simple' as const,
		name,
		style: buttonStyle(text, 0xffffff, 0x005bbb),
		steps: [actionStep('set_brightness', { brightness })],
		feedbacks: [
			feedback(
				'brightness_range',
				{ minimum: brightness, maximum: brightness },
				{ bgcolor: 0x00aa00, color: 0xffffff },
			),
		],
	}
}

function commandPreset(name: string, text: string, actionId: keyof ActionsSchema, bgcolor: number) {
	return {
		type: 'simple' as const,
		name,
		style: buttonStyle(text, 0xffffff, bgcolor),
		steps: [actionStep(actionId, {})],
		feedbacks: [],
	}
}

function osdPreset(name: string, text: string, osdName: string) {
	return {
		type: 'simple' as const,
		name,
		style: buttonStyle(text, 0xffffff, 0x3d405b),
		steps: [actionStep('set_osd', { name: osdName })],
		feedbacks: [],
	}
}

function buttonStyle(text: string, color: number, bgcolor: number) {
	return {
		text,
		size: 'auto' as const,
		color,
		bgcolor,
		show_topbar: false,
	}
}

function actionStep(
	actionId: keyof ActionsSchema,
	options: Record<string, unknown>,
): CompanionButtonStepActions<ModuleSchema> {
	return { down: [{ actionId, options }], up: [] } as unknown as CompanionButtonStepActions<ModuleSchema>
}

function feedback(
	feedbackId: keyof FeedbacksSchema,
	options: Record<string, unknown>,
	style: { bgcolor: number; color: number; text?: string },
): CompanionPresetFeedback<FeedbacksSchema> {
	return { feedbackId, options, style } as unknown as CompanionPresetFeedback<FeedbacksSchema>
}

function presetButtonId(id: string): string {
	return `preset_${id
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '_')
		.replace(/^_+|_+$/g, '')}`
}
