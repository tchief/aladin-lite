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
            loop: options.loop || false,
            defaultDuration: options.defaultDuration || 5,
            autoStart: options.autoStart || false,
            onStart: options.onStart,
            onStop: options.onStop,
            onStepChange: options.onStepChange,
            onComplete: options.onComplete
        };
        
        this.currentStepIndex = -1;
        this.isPlaying = false;
        this.isPaused = false;
        this.playbackTimer = null;
        this.animationInProgress = false;
        
        if (this.options.autoStart && this.steps.length > 0) {
            this.start();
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
        if (this.steps.length === 0) {
            console.warn('Tour has no steps to play');
            return;
        }
        
        if (this.isPaused) {
            this.resume();
            return;
        }
        
        this.isPlaying = true;
        this.isPaused = false;
        this.currentStepIndex = -1;
        
        if (this.options.onStart) {
            this.options.onStart();
        }
        
        this.next();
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
        
        if (this.options.onStop) {
            this.options.onStop();
        }
    }
    
    /**
     * Pause the tour
     */
    pause() {
        if (!this.isPlaying || this.isPaused) {
            return;
        }
        
        this.isPaused = true;
        
        if (this.playbackTimer) {
            clearTimeout(this.playbackTimer);
            this.playbackTimer = null;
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
        
        // If we were in the middle of a step, continue to next
        if (!this.animationInProgress) {
            this.scheduleNextStep();
        }
    }
    
    /**
     * Go to the next step
     */
    next() {
        if (this.steps.length === 0) {
            return;
        }
        
        if (this.animationInProgress) {
            return;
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
        if (this.steps.length === 0 || this.animationInProgress) {
            return;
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
        if (index < 0 || index >= this.steps.length) {
            console.warn(`Invalid step index: ${index}`);
            return;
        }
        
        // Cancel any pending step transition
        if (this.playbackTimer) {
            clearTimeout(this.playbackTimer);
            this.playbackTimer = null;
        }
        
        const step = this.steps[index];
        const duration = step.duration || this.options.defaultDuration;
        
        this.animationInProgress = true;
        
        // Apply step configuration
        this.applyStep(step, duration, () => {
            this.animationInProgress = false;
            
            // Call step enter callback
            if (step.onEnter) {
                step.onEnter(index);
            }
            
            // Call step change callback
            if (this.options.onStepChange) {
                this.options.onStepChange(index, step);
            }
            
            // Schedule next step if playing
            if (this.isPlaying && !this.isPaused) {
                this.scheduleNextStep();
            }
        });
    }
    
    /**
     * Apply a tour step configuration
     * @private
     */
    applyStep(step, duration, callback) {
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
        
        // Check if we need complex animation (zoom out -> move -> zoom in)
        // Use complex animation if transitionFov is specified or if zooming in significantly
        const needsComplexAnimation = step.ra !== undefined && 
                                     step.dec !== undefined && 
                                     (step.transitionFov !== undefined || targetFov < currentFov * 0.5);
        
        if (needsComplexAnimation) {
            // Complex animation sequence: zoom out -> move -> zoom in
            const zoomOutDuration = step.zoomOutDuration || 2; // 2 seconds default (doubled for smoother animation)
            const moveDuration = step.moveDuration || duration || this.options.defaultDuration;
            const zoomInDuration = step.zoomInDuration || 2; // 2 seconds default (doubled for smoother animation)
            const transitionFov = step.transitionFov || Math.max(currentFov, targetFov * 10, 30); // Intermediate FOV
            
            // Step 1: Zoom out
            this.aladin.zoomToFoV(transitionFov, zoomOutDuration, () => {
                // Step 2: Move to new position
                this.aladin.animateToRaDec(step.ra, step.dec, moveDuration, () => {
                    // Step 3: Zoom in to target FOV
                    this.aladin.zoomToFoV(targetFov, zoomInDuration, () => {
                        if (callback) callback();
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
            
            // If no animations, call callback immediately
            if (animations.length === 0) {
                if (callback) callback();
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
        
        // If no animations, call callback immediately
        if (animations.length === 0) {
            if (callback) {
                callback();
            }
        }
    }
    
    /**
     * Schedule the next step after a delay
     * @private
     */
    scheduleNextStep() {
        // Wait a moment at each step before continuing
        const pauseDuration = 3000; // 3 seconds pause at each step (default)
        
        this.playbackTimer = setTimeout(() => {
            if (this.isPlaying && !this.isPaused) {
                this.next();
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