/** One creature with the color of its line and cursor, each letter of its rows is a pixel of that color and any other character is empty */
export type Creature = { accent: string; colors: Record<string, string>; rows: string[]; handRight: Record<number, string> }

export const CREATURES: Creature[] = [
  // ghost
  {
    accent: '#9aa5f0',
    colors: {"W": "#eef0ff", "E": "#2a2744", "C": "#ffb3c7", "L": "#c9cdf5"},
    rows: [
      '....WWWWWW.......',
      '..WWWWWWWWWW.....',
      '.WWWWWWWWWWWW....',
      '.WWWEWWWWEWWW.WW.',
      '.WWWEWWWWEWWW.WW.',
      '.WCCWWEEWWCCWWW..',
      '.WWWWWWWWWWWWW...',
      '.WWWWWWWWWWWW....',
      '.LWWWWWWWWWWL....',
      '.LL.LLL.LLL.L....',
    ],
    handRight: {
      2: '.WWWWWWWWWWWW..WW',
      3: '.WWWEWWWWEWWW..WW',
      4: '.WWWEWWWWEWWW.WW.',
    },
  },
  // axolotl
  {
    accent: '#f0608f',
    colors: {"P": "#ffb3cf", "R": "#f0608f", "E": "#3a2038", "C": "#ff8db3", "L": "#ffe3ee"},
    rows: [
      '....PPPPPP.......',
      'R.PPPPPPPPPP.R...',
      '.RPPPPPPPPPPR....',
      'RRPPEPPPPEPPRR.P.',
      '.RPPEPPPPEPPR.PP.',
      'R.PCCPEEPCCP.RP..',
      '...PPPPPPPPPPP...',
      '...PPLLLLPPPP....',
      '...PPLLLLPP......',
      '...PP....PP......',
    ],
    handRight: {
      2: '.RPPPPPPPPPPR...P',
      3: 'RRPPEPPPPEPPRR.PP',
      4: '.RPPEPPPPEPPR..P.',
    },
  },
  // cat
  {
    accent: '#ffb35c',
    colors: {"O": "#ffb35c", "D": "#e58a2e", "E": "#33241a", "C": "#ff8f9e", "L": "#fff0dc"},
    rows: [
      '..O......O.......',
      '..OO....OO.......',
      '..OOODDOOOO......',
      '.OOOODDOOOOO.LL..',
      '.OOEOOOOEOOO.OO..',
      '.OOEOOOOEOOO.OO..',
      '.OCLLCCLLCOOOO...',
      '..OOLLLLOOOOO....',
      '...OLLLLOO.......',
      '...LL..LL........',
    ],
    handRight: {
      2: '..OOODDOOOO...LL.',
      3: '.OOOODDOOOOO..OO.',
      4: '.OOEOOOOEOOO.OO..',
    },
  },
  // penguin
  {
    accent: '#5b7be0',
    colors: {"N": "#3f5bb5", "W": "#f7f9ff", "E": "#1d2036", "C": "#ffb3c7", "Y": "#ffb238"},
    rows: [
      '....NNNNNN.......',
      '..NNNNNNNNNN.....',
      '..NWWWNNWWWN.....',
      '.NNWEWWWWEWNN.NN.',
      '.NNWEWWWWEWNN.NN.',
      '.NNCWWYYWWCNNNN..',
      '.NNWWWWWWWWNNN...',
      '.NNWWWWWWWWNN....',
      '..NNWWWWWWNN.....',
      '...YYY..YYY......',
    ],
    handRight: {
      2: '..NWWWNNWWWN...NN',
      3: '.NNWEWWWWEWNN..NN',
      4: '.NNWEWWWWEWNN.NN.',
    },
  },
]
