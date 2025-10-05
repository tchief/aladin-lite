// Copyright 2013 - UDS/CNRS
// The Aladin Lite program is distributed under the terms
// of the GNU General Public License version 3.
//
// This file is part of Aladin Lite.
//
//    Aladin Lite is free software: you can redistribute it and/or modify
//    it under the terms of the GNU General Public License as published by
//    the Free Software Foundation, version 3 of the License.
//
//    Aladin Lite is distributed in the hope that it will be useful,
//    but WITHOUT ANY WARRANTY; without even the implied warranty of
//    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
//    GNU General Public License for more details.
//
//    The GNU General Public License is available in COPYING file
//    along with Aladin Lite.
//

/******************************************************************************
 * Aladin Lite project
 * 
 * File Tour.js
 * 
 * Interactive tour functionality allowing navigation through astronomical objects
 * 
 * Author: Tour functionality implementation
 * 
 *****************************************************************************/

/**
 * @typedef {Object} TourStep
 * @property {string} [name] - Name of the step/object
 * @property {number} ra - Right ascension in degrees
 * @property {number} dec - Declination in degrees
 * @property {number} [fov] - Field of view in degrees
 * @property {string} [description] - Description text for this step
 * @property {number} [duration] - Duration in seconds for this step transition
 * @property {Function} [onEnter] - Callback when entering this step
 * @property {Function} [onLeave] - Callback when leaving this step
 * @property {Object} [overlay] - Overlay configuration for this step
 * @property {number} [overlay.opacity] - Opacity value from 0 to 1
 * @property {string} [overlay.survey] - Survey ID or URL for overlay
 */

/**
 * @typedef {Object} TourOptions
 * @property {boolean} [loop=false] - Whether to loop the tour
 * @property {number} [defaultDuration=5] - Default transition duration in seconds
 * @property {boolean} [autoStart=false] - Whether to start automatically
 * @property {Function} [onStart] - Callback when tour starts
 * @property {Function} [onStop] - Callback when tour stops
 * @property {Function} [onStepChange] - Callback when step changes
 * @property {Function} [onComplete] - Callback when tour completes
 */

// Default animation parameters
const DEFAULT_ANIMATION = {
    transitionFov: 180,
    zoomOutDuration: 2,
    zoomInDuration: 2,
    moveDuration: 3,
    pauseDuration: 1500,
    defaultStepDuration: 4
};

export class Tour {
    /**
     * Creates a new Tour instance
     * @param {Aladin} aladin - The Aladin instance
     * @param {TourStep[]} steps - Array of tour steps
     * @param {TourOptions} [options={}] - Tour configuration options
     */
    constructor(aladin, steps = [], options = {}) {
        this.aladin = aladin;
        this.steps = steps;
        this.options = {
            loop: options.loop !== undefined ? options.loop : true, // Default true for circular tour
            defaultDuration: options.defaultDuration || DEFAULT_ANIMATION.defaultStepDuration,
            autoStart: options.autoStart || false,
            transitionFov: options.transitionFov || DEFAULT_ANIMATION.transitionFov,
            zoomOutDuration: options.zoomOutDuration || DEFAULT_ANIMATION.zoomOutDuration,
            zoomInDuration: options.zoomInDuration || DEFAULT_ANIMATION.zoomInDuration,
            moveDuration: options.moveDuration || DEFAULT_ANIMATION.moveDuration,
            pauseDuration: options.pauseDuration || DEFAULT_ANIMATION.pauseDuration,
            onStart: options.onStart,
            onStop: options.onStop,
            onStepChange: options.onStepChange,
            onComplete: options.onComplete,
            showUI: options.showUI !== false, // Default true
            uiTheme: options.uiTheme || options.theme || 'default', // Support both uiTheme and theme
            tourTitle: options.tourTitle || 'Interactive Tour',
            showTourDesc: options.showTourDesc !== false, // Default true
            showTourSteps: options.showTourSteps !== false, // Default true
            showTourButtons: options.showTourButtons !== false, // Default true
            customTheme: options.customTheme || null // Allow fully custom theme
        };
        
        this.currentStepIndex = -1;
        this.isPlaying = false;
        this.isPaused = false;
        this.playbackTimer = null;
        this.animationInProgress = false;
        
        // Create UI if enabled
        if (this.options.showUI) {
            this.createUI();
        }
        
        // Add keyboard listener for space key
        this.setupKeyboardListener();
        
        if (this.options.autoStart && this.steps.length > 0) {
            this.start();
        }
    }
    
    /**
     * Setup keyboard listener for tour control
     * @private
     */
    setupKeyboardListener() {
        document.addEventListener('keydown', (e) => {
            if (e.code === 'Space') {
                e.preventDefault();
                if (!this.isPlaying) {
                    this.start();
                } else if (this.isPaused) {
                    this.resume();
                } else {
                    this.pause();
                }
            }
        });
    }
    
    /**
     * Create tour UI components
     * @private
     */
    createUI() {
        const container = this.aladin.aladinDiv;
        if (!container) {
            console.warn('Tour: Aladin container not found, cannot create UI');
            return;
        }
        
        // Add default styles
        const styleId = 'aladin-tour-styles';
        if (!document.getElementById(styleId)) {
            const style = document.createElement('style');
            style.id = styleId;
            style.textContent = this.getUIStyles();
            document.head.appendChild(style);
        }
        
        // Create controls
        const controls = document.createElement('div');
        controls.className = 'aladin-tour-controls';
        controls.style.display = this.options.showTourButtons ? 'flex' : 'none';
        controls.innerHTML = `
            <button class="aladin-tour-btn" id="aladin-tour-start">Start Tour</button>
            <button class="aladin-tour-btn" id="aladin-tour-pause" style="display:none">Pause</button>
            <button class="aladin-tour-btn" id="aladin-tour-stop" style="display:none">Stop</button>
            <button class="aladin-tour-btn" id="aladin-tour-prev" style="display:none">Previous</button>
            <button class="aladin-tour-btn" id="aladin-tour-next" style="display:none">Next</button>
        `;
        container.appendChild(controls);
        
        // Create info panel
        const info = document.createElement('div');
        info.className = 'aladin-tour-info';
        info.style.display = 'none';
        info.innerHTML = `
            <h3 class="aladin-tour-title">${this.options.tourTitle}</h3>
            ${this.options.showTourDesc ? '<p class="aladin-tour-description"></p>' : ''}
            ${this.options.showTourSteps ? `
            <div class="aladin-tour-progress">
                <span class="aladin-tour-step-num">Step 1 of ${this.steps.length}</span>
                <div class="aladin-tour-progress-bar">
                    <div class="aladin-tour-progress-fill"></div>
                </div>
            </div>` : ''}
        `;
        container.appendChild(info);
        
        // Store references
        this.ui = {
            controls,
            info,
            startBtn: controls.querySelector('#aladin-tour-start'),
            pauseBtn: controls.querySelector('#aladin-tour-pause'),
            stopBtn: controls.querySelector('#aladin-tour-stop'),
            prevBtn: controls.querySelector('#aladin-tour-prev'),
            nextBtn: controls.querySelector('#aladin-tour-next'),
            title: info.querySelector('.aladin-tour-title'),
            description: this.options.showTourDesc ? info.querySelector('.aladin-tour-description') : null,
            stepNum: this.options.showTourSteps ? info.querySelector('.aladin-tour-step-num') : null,
            progressFill: this.options.showTourSteps ? info.querySelector('.aladin-tour-progress-fill') : null
        };
        
        // Attach event listeners
        this.ui.startBtn.addEventListener('click', () => this.start());
        this.ui.pauseBtn.addEventListener('click', () => {
            if (this.isPaused) {
                this.resume();
                this.ui.pauseBtn.textContent = 'Pause';
            } else {
                this.pause();
                this.ui.pauseBtn.textContent = 'Resume';
            }
        });
        this.ui.stopBtn.addEventListener('click', () => this.stop());
        this.ui.prevBtn.addEventListener('click', () => this.previous());
        this.ui.nextBtn.addEventListener('click', () => this.next());
    }
    
    /**
     * Get UI styles based on theme
     * @private
     */
    getUIStyles() {
        const themes = {
            default: {
                primaryGradient: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                hoverShadow: 'rgba(102, 126, 234, 0.4)',
                infoBg: 'linear-gradient(135deg, rgba(0,0,0,0.9) 0%, rgba(50,0,50,0.9) 100%)',
                titleColor: '#667eea'
            },
            mars: {
                primaryGradient: 'linear-gradient(135deg, rgba(139, 69, 69, 0.9) 0%, rgba(160, 82, 45, 0.9) 100%)',
                hoverShadow: 'rgba(139, 69, 69, 0.3)',
                infoBg: 'linear-gradient(135deg, rgba(0,0,0,0.9) 0%, rgba(50,0,0,0.9) 100%)',
                titleColor: '#d97f7f'
            },
            venus: {
                primaryGradient: 'linear-gradient(135deg, rgba(255, 193, 7, 0.9) 0%, rgba(255, 152, 0, 0.9) 100%)',
                hoverShadow: 'rgba(255, 193, 7, 0.4)',
                infoBg: 'linear-gradient(135deg, rgba(0,0,0,0.9) 0%, rgba(60,40,0,0.9) 100%)',
                titleColor: '#ffc107'
            },
            moon: {
                primaryGradient: 'linear-gradient(135deg, rgba(192, 192, 192, 0.9) 0%, rgba(128, 128, 128, 0.9) 100%)',
                hoverShadow: 'rgba(192, 192, 192, 0.4)',
                infoBg: 'linear-gradient(135deg, rgba(0,0,0,0.9) 0%, rgba(40,40,40,0.9) 100%)',
                titleColor: '#c0c0c0'
            },
            jupiter: {
                primaryGradient: 'linear-gradient(135deg, rgba(205, 133, 63, 0.9) 0%, rgba(184, 134, 11, 0.9) 100%)',
                hoverShadow: 'rgba(205, 133, 63, 0.4)',
                infoBg: 'linear-gradient(135deg, rgba(0,0,0,0.9) 0%, rgba(50,30,10,0.9) 100%)',
                titleColor: '#cd853f'
            },
            saturn: {
                primaryGradient: 'linear-gradient(135deg, rgba(255, 215, 0, 0.9) 0%, rgba(218, 165, 32, 0.9) 100%)',
                hoverShadow: 'rgba(255, 215, 0, 0.4)',
                infoBg: 'linear-gradient(135deg, rgba(0,0,0,0.9) 0%, rgba(50,40,0,0.9) 100%)',
                titleColor: '#ffd700'
            }
        };
        
        // Allow custom theme to override or use predefined theme
        let theme;
        if (this.options.customTheme) {
            // Merge custom theme with default as fallback
            theme = { ...themes.default, ...this.options.customTheme };
        } else {
            theme = themes[this.options.uiTheme] || themes.default;
        }
        
        return `
            .aladin-tour-controls {
                position: absolute;
                bottom: 60px;
                left: 50%;
                transform: translateX(-50%);
                display: flex;
                gap: 15px;
                background: rgba(0, 0, 0, 0.8);
                padding: 15px;
                border-radius: 10px;
                z-index: 1000;
                max-width: 90%;
            }
            .aladin-tour-btn {
                padding: 12px 24px;
                background: ${theme.primaryGradient};
                color: white;
                border: none;
                border-radius: 5px;
                cursor: pointer;
                font-size: 14px;
                font-weight: bold;
                transition: all 0.3s ease;
            }
            .aladin-tour-btn:hover {
                transform: translateY(-2px);
                box-shadow: 0 6px 20px ${theme.hoverShadow};
            }
            .aladin-tour-btn:disabled {
                opacity: 0.5;
                cursor: not-allowed;
            }
            .aladin-tour-info {
                position: absolute;
                top: 60px;
                right: 60px;
                background: ${theme.infoBg};
                color: white;
                padding: 20px;
                border-radius: 10px;
                max-width: 350px;
                z-index: 1000;
                box-shadow: 0 10px 30px rgba(0,0,0,0.5);
            }
            .aladin-tour-title {
                margin-top: 0;
                color: ${theme.titleColor};
                font-size: 24px;
            }
            .aladin-tour-description {
                line-height: 1.6;
                color: #e0e0e0;
                margin: 15px 0;
            }
            .aladin-tour-progress {
                margin-top: 15px;
                padding-top: 15px;
                border-top: 1px solid rgba(255,255,255,0.2);
            }
            .aladin-tour-step-num {
                font-size: 12px;
                opacity: 0.8;
            }
            .aladin-tour-progress-bar {
                width: 100%;
                height: 4px;
                background: rgba(255, 255, 255, 0.2);
                border-radius: 2px;
                margin-top: 10px;
                overflow: hidden;
            }
            .aladin-tour-progress-fill {
                height: 100%;
                background: ${theme.primaryGradient};
                transition: width 0.3s ease;
                width: 0%;
            }
        `;
    }
    
    /**
     * Update UI state
     * @private
     */
    updateUI() {
        if (!this.ui) return;
        
        const step = this.getCurrentStep();
        const index = this.getCurrentStepIndex();
        
        // Update info
        if (step) {
            if (this.ui.title) {
                // Keep the tour title, don't change it per step
            }
            if (this.ui.description) {
                this.ui.description.innerHTML = `<strong>${step.name || `Location ${index + 1}`}</strong><br>${step.description || ''}`;
            }
            if (this.ui.stepNum) {
                this.ui.stepNum.textContent = `Step ${index + 1} of ${this.steps.length}`;
            }
            if (this.ui.progressFill) {
                const progress = ((index + 1) / this.steps.length) * 100;
                this.ui.progressFill.style.width = progress + '%';
            }
        }
    }
    
    /**
     * Add a step to the tour
     * @param {TourStep} step - The step to add
     * @param {number} [index] - Optional index to insert at
     */
    addStep(step, index) {
        if (index !== undefined && index >= 0 && index <= this.steps.length) {
            this.steps.splice(index, 0, step);
        } else {
            this.steps.push(step);
        }
    }
    
    /**
     * Remove a step from the tour
     * @param {number} index - Index of step to remove
     */
    removeStep(index) {
        if (index >= 0 && index < this.steps.length) {
            this.steps.splice(index, 1);
            // Adjust current step if necessary
            if (this.currentStepIndex >= index && this.currentStepIndex > 0) {
                this.currentStepIndex--;
            }
        }
    }
    
    /**
     * Clear all steps
     */
    clearSteps() {
        this.stop();
        this.steps = [];
        this.currentStepIndex = -1;
    }
    
    /**
     * Start the tour from the beginning or resume from pause
     */
    start() {
        console.log('Tour.start() called');
        if (this.steps.length === 0) {
            console.warn('Tour has no steps to play');
            return;
        }
        
        if (this.isPaused) {
            console.log('Tour is paused, resuming');
            this.resume();
            return;
        }
        
        console.log('Tour: Starting with', this.steps.length, 'steps');
        // Reset to beginning for restart
        this.isPlaying = true;
        this.isPaused = false;
        this.currentStepIndex = 0; // Start from 0, not -1
        
        // Update UI
        if (this.ui) {
            this.ui.info.style.display = 'block';
            this.ui.startBtn.style.display = 'none';
            this.ui.pauseBtn.style.display = 'inline-block';
            this.ui.stopBtn.style.display = 'inline-block';
            this.ui.prevBtn.style.display = 'inline-block';
            this.ui.nextBtn.style.display = 'inline-block';
        }
        
        if (this.options.onStart) {
            console.log('Tour: Calling onStart callback');
            this.options.onStart();
        }
        
        // Go directly to first step instead of calling next()
        console.log('Tour: Going to step 0');
        this.goToStep(0);
    }
    
    /**
     * Stop the tour and reset to beginning
     */
    stop() {
        this.isPlaying = false;
        this.isPaused = false;
        
        if (this.playbackTimer) {
            clearTimeout(this.playbackTimer);
            this.playbackTimer = null;
        }
        
        // Stop any ongoing animations
        this.aladin.stopAnimation();
        
        if (this.currentStepIndex >= 0 && this.currentStepIndex < this.steps.length) {
            const currentStep = this.steps[this.currentStepIndex];
            if (currentStep.onLeave) {
                currentStep.onLeave(this.currentStepIndex);
            }
        }
        
        this.currentStepIndex = -1;
        this.animationInProgress = false;
        
        // Update UI
        if (this.ui) {
            this.ui.info.style.display = 'none';
            this.ui.startBtn.style.display = 'inline-block';
            this.ui.startBtn.textContent = 'Start Tour'; // Keep consistent text
            this.ui.pauseBtn.style.display = 'none';
            this.ui.pauseBtn.textContent = 'Pause'; // Reset pause button text
            this.ui.stopBtn.style.display = 'none';
            this.ui.prevBtn.style.display = 'none';
            this.ui.nextBtn.style.display = 'none';
        }
        
        if (this.options.onStop) {
            this.options.onStop();
        }
    }
    
    /**
     * Pause the tour
     */
    pause() {
        console.log('Tour.pause() called, current state:', {
            isPlaying: this.isPlaying,
            isPaused: this.isPaused
        });
        
        if (!this.isPlaying || this.isPaused) {
            console.log('Tour.pause() - already paused or not playing, returning');
            return;
        }
        
        this.isPaused = true;
        console.log('Tour.pause() - set isPaused to true');
        
        // Cancel any scheduled timers
        if (this.playbackTimer) {
            clearTimeout(this.playbackTimer);
            this.playbackTimer = null;
        }
        
        if (this.animationCompleteTimer) {
            clearTimeout(this.animationCompleteTimer);
            this.animationCompleteTimer = null;
        }
        
        // Pause any ongoing animations
        this.aladin.stopAnimation();
    }
    
    /**
     * Resume the tour from pause
     */
    resume() {
        if (!this.isPaused) {
            return;
        }
        
        this.isPaused = false;
        console.log('Tour.resume() - set isPaused to false');
        
        // Schedule next step after resuming
        this.scheduleNextStep();
    }
    
    /**
     * Go to the next step
     */
    next() {
        if (this.steps.length === 0) {
            return;
        }
        
        // Cancel any pending animation
        if (this.animationInProgress) {
            this.aladin.stopAnimation();
            this.animationInProgress = false;
        }
        
        // Cancel any scheduled next step
        if (this.playbackTimer) {
            clearTimeout(this.playbackTimer);
            this.playbackTimer = null;
        }
        
        // Leave current step
        if (this.currentStepIndex >= 0 && this.currentStepIndex < this.steps.length) {
            const currentStep = this.steps[this.currentStepIndex];
            if (currentStep.onLeave) {
                currentStep.onLeave(this.currentStepIndex);
            }
        }
        
        // Move to next step
        this.currentStepIndex++;
        
        // Check if we've reached the end
        if (this.currentStepIndex >= this.steps.length) {
            if (this.options.loop) {
                this.currentStepIndex = 0;
            } else {
                this.complete();
                return;
            }
        }
        
        this.goToStep(this.currentStepIndex);
    }
    
    /**
     * Go to the previous step
     */
    previous() {
        if (this.steps.length === 0) {
            return;
        }
        
        // Cancel any pending animation
        if (this.animationInProgress) {
            this.aladin.stopAnimation();
            this.animationInProgress = false;
        }
        
        // Cancel any scheduled next step
        if (this.playbackTimer) {
            clearTimeout(this.playbackTimer);
            this.playbackTimer = null;
        }
        
        // Leave current step
        if (this.currentStepIndex >= 0 && this.currentStepIndex < this.steps.length) {
            const currentStep = this.steps[this.currentStepIndex];
            if (currentStep.onLeave) {
                currentStep.onLeave(this.currentStepIndex);
            }
        }
        
        // Move to previous step
        this.currentStepIndex--;
        
        // Check if we've gone before the start
        if (this.currentStepIndex < 0) {
            if (this.options.loop) {
                this.currentStepIndex = this.steps.length - 1;
            } else {
                this.currentStepIndex = 0;
            }
        }
        
        this.goToStep(this.currentStepIndex);
    }
    
    /**
     * Go to a specific step by index
     * @param {number} index - The step index
     */
    goToStep(index) {
        console.log(`Tour.goToStep(${index}) called`);
        if (index < 0 || index >= this.steps.length) {
            console.warn(`Invalid step index: ${index}`);
            return;
        }
        
        // Cancel any pending step transition
        if (this.playbackTimer) {
            console.log('Tour: Cancelling previous timer');
            clearTimeout(this.playbackTimer);
            this.playbackTimer = null;
        }
        
        const step = this.steps[index];
        const duration = step.duration || this.options.defaultDuration;
        console.log(`Tour: Step ${index} - ${step.name}, duration: ${duration}`);
        
        this.currentStepIndex = index; // Make sure index is set
        this.animationInProgress = true;
        
        // Call step change callback immediately to update UI
        if (this.options.onStepChange) {
            console.log('Tour: Calling onStepChange callback');
            this.options.onStepChange(index, step);
        }
        
        // Apply step configuration
        console.log('Tour: Applying step configuration');
        
        // Wrap callback in setTimeout to ensure it's always async
        // This prevents issues when animation completes synchronously
        this.applyStep(step, duration, () => {
            this.animationCompleteTimer = setTimeout(() => {
                console.log(`Tour: Step ${index} animation complete, isPaused=${this.isPaused}`);
                this.animationInProgress = false;
                
                // Call step enter callback
                if (step.onEnter) {
                    step.onEnter(index);
                }
                
                // Update UI
                this.updateUI();
                
                // Schedule next step if playing and not paused
                if (this.isPlaying && !this.isPaused) {
                    console.log('Tour: Scheduling next step');
                    this.scheduleNextStep();
                } else {
                    console.log('Tour: Not scheduling next step (playing:', this.isPlaying, ', paused:', this.isPaused, ')');
                }
            }, 0); // Execute on next tick
        });
    }
    
    /**
     * Apply a tour step configuration
     * @private
     */
    applyStep(step, duration, callback) {
        console.log('Tour.applyStep() called for step:', step.name);
        // Get default FOV from first step if not specified
        const getDefaultFov = () => {
            // Find first step with FOV defined
            for (let s of this.steps) {
                if (s.fov !== undefined) {
                    return s.fov;
                }
            }
            return this.aladin.getFov()[0]; // Fallback to current FOV
        };
        
        const targetFov = step.fov !== undefined ? step.fov : getDefaultFov();
        const currentFov = this.aladin.getFov()[0];
        console.log(`Tour: Current FOV: ${currentFov}, Target FOV: ${targetFov}`);
        
        // Check if we need complex animation (zoom out -> move -> zoom in)
        // Use complex animation if transitionFov is specified or if zooming in significantly
        // But not if we're already at the transition FOV
        const needsComplexAnimation = step.ra !== undefined && 
                                     step.dec !== undefined && 
                                     (step.transitionFov !== undefined || targetFov < currentFov * 0.5) &&
                                     !(currentFov >= 179 && targetFov >= 179); // Skip complex animation if already zoomed out
        
        let hasAnimations = false;
        
        if (needsComplexAnimation) {
            console.log('Tour: Using complex animation (zoom out -> move -> zoom in)');
            hasAnimations = true;
            
            // Guard against multiple callback invocations
            let callbackCalled = false;
            const safeCallback = () => {
                if (!callbackCalled && callback) {
                    callbackCalled = true;
                    console.log('Tour: Calling callback (guarded)');
                    callback();
                }
            };
            
            // Additional guards for each animation stage
            let zoomOutComplete = false;
            let moveComplete = false;
            let zoomInComplete = false;
            
            // Complex animation sequence: zoom out -> move -> zoom in
            const zoomOutDuration = step.zoomOutDuration || this.options.zoomOutDuration;
            const moveDuration = step.moveDuration || this.options.moveDuration;
            const zoomInDuration = step.zoomInDuration || this.options.zoomInDuration;
            const transitionFov = step.transitionFov || this.options.transitionFov;
            console.log(`Tour: Animation params - zoomOut: ${zoomOutDuration}s, move: ${moveDuration}s, zoomIn: ${zoomInDuration}s`);
            
            // Step 1: Zoom out
            console.log(`Tour: Starting zoom out to FOV ${transitionFov}`);
            this.aladin.zoomToFoV(transitionFov, zoomOutDuration, () => {
                if (zoomOutComplete) return; // Prevent multiple calls
                zoomOutComplete = true;
                console.log(`Tour: Zoom out complete, moving to RA: ${step.ra}, Dec: ${step.dec}`);
                // Step 2: Move to new position
                this.aladin.animateToRaDec(step.ra, step.dec, moveDuration, () => {
                    if (moveComplete) return; // Prevent multiple calls
                    moveComplete = true;
                    console.log(`Tour: Move complete, zooming in to FOV ${targetFov}`);
                    // Step 3: Zoom in to target FOV
                    this.aladin.zoomToFoV(targetFov, zoomInDuration, () => {
                        if (zoomInComplete) return; // Prevent multiple calls
                        zoomInComplete = true;
                        console.log('Tour: Complex animation complete');
                        safeCallback();
                    });
                });
            });
        } else {
            // Simple animation - original logic
            const animations = [];
            let animationsComplete = 0;
            
            const checkComplete = () => {
                animationsComplete++;
                if (animationsComplete >= animations.length && callback) {
                    callback();
                }
            };
            
            // Animate to position
            if (step.ra !== undefined && step.dec !== undefined) {
                animations.push('position');
                this.aladin.animateToRaDec(step.ra, step.dec, duration, () => {
                    checkComplete();
                });
            }
            
            // Animate field of view only if different from current
            if (Math.abs(targetFov - currentFov) > 0.01) {
                if (animations.length === 0) {
                    animations.push('fov');
                    this.aladin.zoomToFoV(targetFov, duration, () => {
                        checkComplete();
                    });
                } else {
                    // If animating position too, change FOV without separate animation
                    setTimeout(() => {
                        this.aladin.setFoV(targetFov);
                    }, duration * 500); // Set FOV halfway through
                }
            }
            
            // If no animations in simple mode, call callback immediately
            if (animations.length === 0 && callback) {
                callback();
            } else if (animations.length > 0) {
                hasAnimations = true;
            }
        }
        
        // Apply overlay settings
        if (step.overlay) {
            if (step.overlay.survey) {
                const overlayLayer = this.aladin.getOverlayImageLayer();
                if (overlayLayer) {
                    overlayLayer.setSurvey(step.overlay.survey);
                } else {
                    this.aladin.setOverlayImageLayer(step.overlay.survey);
                }
            }
            
            if (step.overlay.opacity !== undefined) {
                const overlayLayer = this.aladin.getOverlayImageLayer();
                if (overlayLayer) {
                    overlayLayer.setOpacity(step.overlay.opacity);
                }
            }
        }
        
        // If no animations at all, call callback immediately
        if (!hasAnimations && callback) {
            callback();
        }
    }
    
    /**
     * Schedule the next step after a delay
     * @private
     */
    scheduleNextStep() {
        // Don't schedule if paused
        if (this.isPaused) {
            console.log('Tour: Not scheduling next step - tour is paused');
            return;
        }
        
        // Wait a moment at each step before continuing
        const pauseDuration = this.options.pauseDuration;
        console.log(`Tour: Scheduling next step in ${pauseDuration}ms, isPaused=${this.isPaused}`);
        console.trace('scheduleNextStep called from:');
        
        this.playbackTimer = setTimeout(() => {
            console.log('Tour: Timer triggered, calling next()');
            if (this.isPlaying && !this.isPaused) {
                this.next();
            } else {
                console.log('Tour: Timer triggered but not advancing (playing:', this.isPlaying, ', paused:', this.isPaused, ')');
            }
        }, pauseDuration);
    }
    
    /**
     * Complete the tour
     * @private
     */
    complete() {
        this.isPlaying = false;
        this.isPaused = false;
        
        if (this.options.onComplete) {
            this.options.onComplete();
        }
        
        // Stop and reset UI
        this.stop();
    }
    
    /**
     * Get the current step index
     * @returns {number} Current step index
     */
    getCurrentStepIndex() {
        return this.currentStepIndex;
    }
    
    /**
     * Get the current step
     * @returns {TourStep|null} Current step or null
     */
    getCurrentStep() {
        if (this.currentStepIndex >= 0 && this.currentStepIndex < this.steps.length) {
            return this.steps[this.currentStepIndex];
        }
        return null;
    }
    
    /**
     * Get all steps
     * @returns {TourStep[]} Array of all steps
     */
    getSteps() {
        return this.steps;
    }
    
    /**
     * Get tour playing status
     * @returns {boolean} Whether tour is playing
     */
    getIsPlaying() {
        return this.isPlaying;
    }
    
    /**
     * Get tour paused status
     * @returns {boolean} Whether tour is paused
     */
    getIsPaused() {
        return this.isPaused;
    }
}