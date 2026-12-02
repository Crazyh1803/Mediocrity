(function (root) {
  'use strict';

  // Music library. Each song is a set of stems that play in sync; each stem's
  // volume follows the beam tilt through a mix curve per side.
  //
  // Curves are [degrees from level, gain 0..1] points, sorted by degrees and
  // read with linear interpolation (clamped at both ends).
  //   slackers:      beam tilted left  (theta < 0)
  //   overachievers: beam tilted right (theta > 0)
  // Inside the Golden Mean (4.5 deg) every stem should be at full gain.
  //
  // To add a song: drop its stems in assets/audio/ and add an entry below.
  // Files load through <audio src>, so this works from file:// too.
  var Mediocrity = root.Mediocrity = root.Mediocrity || {};

  var DIR = 'assets/audio/';

  var songs = [
    {
      id: 'porch-light-glow',
      title: 'Porch Light Glow',
      stems: [
        {
          id: 'other',
          src: DIR + 'Porch Light Glow (Gritty Vinyl)_other.m4a',
          // The melody is what the overachievers drop first
          slackers: [[4.5, 1], [18, 1], [30, 0.6]],
          overachievers: [[4.5, 1], [12, 0]]
        },
        {
          id: 'bass',
          src: DIR + 'Porch Light Glow (Gritty Vinyl)_bass.m4a',
          // The floor thins out on either side once the drift is clear
          slackers: [[8, 1], [18, 0.35]],
          overachievers: [[8, 1], [18, 0.5]]
        },
        {
          id: 'drums',
          src: DIR + 'Porch Light Glow (Gritty Vinyl)_drums.m4a',
          // The slackers lose the beat first
          slackers: [[4.5, 1], [12, 0]],
          overachievers: [[4.5, 1], [18, 1], [30, 0.6]]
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
