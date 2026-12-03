(function (root) {
  'use strict';

  // Music library. Each song is a set of stems that play in sync; each stem's
  // volume follows the beam tilt through a mix curve per side.
  //
  // Curves are [degrees from level, gain 0..1] points, sorted by degrees and
  // read with linear interpolation (clamped at both ends).
  //   slackers:      beam tilted left  (theta < 0)
  //   overachievers: beam tilted right (theta > 0)
  // At level every stem should be at full gain. A step (two points at the same
  // degree) cuts a stem the moment that angle is crossed; Music then drops it
  // fast (MUSIC_CUT_SECONDS) instead of easing it out.
  //
  // `artist` shows on the jukebox bar and in Settings > Background Tracks.
  // To add a song: drop its stems in assets/audio/ and add an entry below.
  // Files load through <audio src>, so this works from file:// too.
  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var PHYSICS = (Mediocrity.Config && Mediocrity.Config.PHYSICS) || {};

  var DIR = 'assets/audio/';
  var ARTIST = 'DJ Cipher D';
  var EDGE = typeof PHYSICS.GOLDEN_MEAN_DEG === 'number' ? PHYSICS.GOLDEN_MEAN_DEG : 4.5;

  var FULL = [[0, 1]];
  // Thins slightly as the beam nears the Golden Mean edge, then drops out
  // completely once the beam crosses it
  var CUT_AT_EDGE = [[EDGE * 0.5, 1], [EDGE, 0.65], [EDGE, 0]];

  var songs = [
    {
      id: 'porch-light-glow',
      title: 'Porch Light Glow',
      artist: ARTIST,
      stems: [
        {
          id: 'other',
          src: DIR + 'Porch Light Glow (Gritty Vinyl)_other.m4a',
          // The melody carries through on both sides
          slackers: FULL,
          overachievers: FULL
        },
        {
          id: 'bass',
          src: DIR + 'Porch Light Glow (Gritty Vinyl)_bass.m4a',
          // Drums and bass drop out together on either side
          slackers: CUT_AT_EDGE,
          overachievers: CUT_AT_EDGE
        },
        {
          id: 'drums',
          src: DIR + 'Porch Light Glow (Gritty Vinyl)_drums.m4a',
          // Drums and bass drop out together on either side
          slackers: CUT_AT_EDGE,
          overachievers: CUT_AT_EDGE
        }
      ]
    },
    {
      id: 'dusty-crate-loop',
      title: 'Dusty Crate Loop',
      artist: ARTIST,
      stems: [
        {
          id: 'other',
          src: DIR + 'Dusty Crate Loop (Tight Grit Mix)_other.m4a',
          slackers: FULL,
          overachievers: FULL
        },
        {
          id: 'bass',
          src: DIR + 'Dusty Crate Loop (Tight Grit Mix)_bass.m4a',
          slackers: CUT_AT_EDGE,
          overachievers: CUT_AT_EDGE
        },
        {
          id: 'drums',
          src: DIR + 'Dusty Crate Loop (Tight Grit Mix)_drums.m4a',
          slackers: CUT_AT_EDGE,
          overachievers: CUT_AT_EDGE
        }
      ]
    },
    {
      id: 'midnight-hangang',
      title: 'Midnight Hangang',
      artist: ARTIST,
      stems: [
        {
          id: 'other',
          src: DIR + 'Midnight Hangang (Counter-Beat Bass Groove)_other.m4a',
          slackers: FULL,
          overachievers: FULL
        },
        {
          id: 'bass',
          src: DIR + 'Midnight Hangang (Counter-Beat Bass Groove)_bass.m4a',
          slackers: CUT_AT_EDGE,
          overachievers: CUT_AT_EDGE
        },
        {
          id: 'drums',
          src: DIR + 'Midnight Hangang (Counter-Beat Bass Groove)_drums.m4a',
          slackers: CUT_AT_EDGE,
          overachievers: CUT_AT_EDGE
        },
        {
          id: 'vocals',
          src: DIR + 'Midnight Hangang (Counter-Beat Bass Groove)_vocals.m4a',
          // Vocals carry through with the melody
          slackers: FULL,
          overachievers: FULL
        }
      ]
    },
    {
      id: 'seoul-rain',
      title: 'Seoul Rain',
      artist: ARTIST,
      stems: [
        {
          id: 'other',
          src: DIR + 'Seoul Rain_other.m4a',
          slackers: FULL,
          overachievers: FULL
        },
        {
          id: 'bass',
          src: DIR + 'Seoul Rain_bass.m4a',
          slackers: CUT_AT_EDGE,
          overachievers: CUT_AT_EDGE
        },
        {
          id: 'drums',
          src: DIR + 'Seoul Rain_drums.m4a',
          slackers: CUT_AT_EDGE,
          overachievers: CUT_AT_EDGE
        }
      ]
    }
  ];

  Mediocrity.Songs = {
    list: songs,
    byId: function (id) {
      for (var i = 0; i < songs.length; i++) {
        if (songs[i].id === id) {
          return songs[i];
        }
      }
      return null;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
