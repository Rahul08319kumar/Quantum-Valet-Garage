import os
import wave
import numpy as np

OUT_DIR = "/workspace/assets/audio"
os.makedirs(OUT_DIR, exist_ok=True)
SR = 44100


def save_wav(name, samples):
    samples = np.clip(samples, -1.0, 1.0)
    pcm = (samples * 32767.0).astype(np.int16)
    path = os.path.join(OUT_DIR, name)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())
    print(f"Saved {path} ({len(samples)/SR:.2f}s)")


def env_ad(n, attack_s, decay_s):
    t = np.arange(n) / SR
    a = np.minimum(1.0, t / max(attack_s, 1e-4))
    d = np.exp(-np.maximum(0.0, t - attack_s) / max(decay_s, 1e-4))
    return a * d


def gen_slide():
    """Soft futuristic electric servo glide sound for car sliding."""
    dur = 0.22
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    freq = 170 + 110 * np.sin(np.pi * t / dur)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    tone = 0.35 * np.sin(phase) + 0.12 * np.sin(2 * phase)
    # Filtered gentle tire/air whoosh
    noise = np.random.default_rng(1).normal(0, 1, len(t))
    kernel = np.ones(28) / 28.0
    whoosh = np.convolve(noise, kernel, mode="same") * 0.22
    env = np.sin(np.pi * t / dur) ** 0.7
    save_wav("sfx_slide.wav", (tone + whoosh) * env * 0.7)


def gen_snap():
    """Crisp tactile magnetic click/suspension thump when snapping to grid."""
    dur = 0.14
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    # Warm low thump
    f_low = 140 * np.exp(-t * 28) + 55
    low = np.sin(2 * np.pi * np.cumsum(f_low) / SR) * np.exp(-t * 26)
    # Crisp high click
    click = np.sin(2 * np.pi * 1150 * t) * np.exp(-t * 70) * 0.25
    save_wav("sfx_snap.wav", (low * 0.65 + click) * 0.85)


def gen_portal_warp():
    """Shimmering sci-fi dimensional warp whoosh + harmonic chime."""
    dur = 0.55
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    # Rising & blooming FM sweep
    f_sweep = 220 + 780 * (1 - np.exp(-t * 7.5))
    mod = 90 * np.sin(2 * np.pi * 18 * t) * np.exp(-t * 4)
    phase = 2 * np.pi * np.cumsum(f_sweep + mod) / SR
    sweep = 0.32 * np.sin(phase) * env_ad(len(t), 0.03, 0.18)
    # Shimmer chord (C5, G5, D6)
    chime = (
        0.22 * np.sin(2 * np.pi * 523.25 * t)
        + 0.18 * np.sin(2 * np.pi * 783.99 * t)
        + 0.14 * np.sin(2 * np.pi * 1174.66 * t)
    ) * env_ad(len(t), 0.04, 0.24)
    # Airy burst
    noise = np.random.default_rng(42).normal(0, 1, len(t))
    k = np.ones(14) / 14.0
    air = np.convolve(noise, k, mode="same") * env_ad(len(t), 0.02, 0.12) * 0.25
    save_wav("sfx_portal_warp.wav", (sweep + chime + air) * 0.8)


def gen_portal_swap():
    """Two-tone crystalline phase-shift chime when portals swap every 3 moves."""
    dur = 0.65
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    sig = np.zeros_like(t)
    notes = [(0.0, 587.33), (0.11, 880.0), (0.22, 1174.66)]
    for start, freq in notes:
        mask = t >= start
        dt = t[mask] - start
        e = np.minimum(1.0, dt / 0.012) * np.exp(-dt * 7.5)
        sig[mask] += (0.28 * np.sin(2 * np.pi * freq * dt) + 0.10 * np.sin(2 * np.pi * freq * 2 * dt)) * e
    save_wav("sfx_portal_swap.wav", sig * 0.85)


def gen_blocked():
    """Soft muted double-bump when hitting a wall or one-way restriction."""
    dur = 0.18
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    sig = np.sin(2 * np.pi * 135 * t) * np.exp(-t * 28) * 0.55
    mask = t >= 0.06
    dt = t[mask] - 0.06
    sig[mask] += np.sin(2 * np.pi * 105 * dt) * np.exp(-dt * 30) * 0.45
    save_wav("sfx_blocked.wav", sig * 0.8)


def gen_win():
    """Uplifting sleek major-9th arpeggio fanfare when the red car escapes."""
    dur = 1.45
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    sig = np.zeros_like(t)
    # C5, E5, G5, B5, D6, C6
    arp = [(0.0, 523.25), (0.09, 659.25), (0.18, 783.99), (0.27, 987.77), (0.38, 1174.66), (0.50, 1046.50)]
    for start, freq in arp:
        mask = t >= start
        dt = t[mask] - start
        e = np.minimum(1.0, dt / 0.015) * np.exp(-dt * 2.8)
        sig[mask] += (
            0.22 * np.sin(2 * np.pi * freq * dt)
            + 0.09 * np.sin(2 * np.pi * freq * 2 * dt)
            + 0.04 * np.sin(2 * np.pi * freq * 3 * dt)
        ) * e
    save_wav("sfx_win.wav", sig * 0.78)


def gen_click():
    """Clean minimalist UI tap click."""
    dur = 0.065
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    sig = np.sin(2 * np.pi * 920 * t) * np.exp(-t * 75) * 0.4 + np.sin(2 * np.pi * 1840 * t) * np.exp(-t * 110) * 0.18
    save_wav("sfx_click.wav", sig * 0.8)


def gen_rewind():
    """Tactile pocket-dimension time-rewind whoosh + reverse crystalline shimmer."""
    dur = 0.38
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    # Reverse-envelope sweeping pitch (starts high/airy and pulls inward cleanly)
    f_sweep = 760 * np.exp(-t * 4.2) + 180
    phase = 2 * np.pi * np.cumsum(f_sweep) / SR
    sweep = 0.30 * np.sin(phase) + 0.12 * np.sin(2 * phase)
    # Reverse-swelling shimmer chord (D6 -> A5 -> E5 descending)
    chime = np.zeros_like(t)
    notes = [(0.0, 1174.66), (0.07, 880.0), (0.14, 659.25)]
    for start, freq in notes:
        mask = t >= start
        dt = t[mask] - start
        e = np.minimum(1.0, dt / 0.015) * np.exp(-dt * 11.0)
        chime[mask] += 0.22 * np.sin(2 * np.pi * freq * dt) * e
    # Reversed airy tape-pull whoosh
    noise = np.random.default_rng(77).normal(0, 1, len(t))
    k = np.ones(18) / 18.0
    air = np.convolve(noise, k, mode="same") * (np.sin(np.pi * t / dur) ** 1.4) * 0.24
    env = np.sin(np.pi * t / dur) ** 0.55
    save_wav("sfx_rewind.wav", (sweep * env + chime + air) * 0.85)


if __name__ == "__main__":
    gen_slide()
    gen_snap()
    gen_portal_warp()
    gen_portal_swap()
    gen_blocked()
    gen_win()
    gen_click()
    gen_rewind()
