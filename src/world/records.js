import meteoraCover from '../assets/linkin-park-meteora.webp';
import rideTheLightningCover from '../assets/metallica-ride-the-lightning.webp';
import slipknotCover from '../assets/slipknot-slipknot.webp';
import { getCdnUri } from '../hooks/useCdn';
import recordAudio from './recordAudio.json';

const albumTracks = (album, titles) => titles.map((title, index) => ({
    title,
    src: getCdnUri(`audio/records/${recordAudio[album][index]}.ogg`),
}));

export const RECORDS = [
    {
        album: 'Meteora', artist: 'Linkin Park', cover: meteoraCover, aspect: 894 / 854,
        tracks: albumTracks('meteora', [
            'Foreword', "Don't Stay", 'Somewhere I Belong', 'Lying from You', 'Hit the Floor', 'Easier to Run', 'Faint',
            'Figure.09', 'Breaking the Habit', 'From the Inside', "Nobody's Listening", 'Session', 'Numb',
        ]),
    },
    {
        album: 'Ride the Lightning', artist: 'Metallica', cover: rideTheLightningCover, aspect: 1,
        tracks: albumTracks('ride-the-lightning', [
            'Fight Fire With Fire', 'Ride The Lightning', 'For Whom The Bell Tolls', 'Fade To Black',
            'Trapped Under Ice', 'Escape', 'Creeping Death', 'The Call Of Ktulu',
        ]),
    },
    {
        album: 'Slipknot', artist: 'Slipknot', cover: slipknotCover, aspect: 1,
        tracks: albumTracks('slipknot', [
            '742617000027', '(sic)', 'Eyeless', 'Wait and Bleed', 'Surfacing', 'Spit It Out', 'Tattered & Torn',
            'Me Inside', 'Liberate', 'Prosthetics', 'No Life', 'Diluted', 'Only One', 'Scissors', 'Eeyore',
        ]),
    },
    {
        album: 'Vulgar Display of Power', artist: 'Pantera', aspect: 1,
        cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/a7/82/85/a782854a-566a-c561-e2eb-71d46afc2618/081227974114.jpg/300x300bb.jpg',
        tracks: albumTracks('vulgar-display-of-power', [
            'Mouth for War', 'A New Level', 'Walk', 'Fucking Hostile', 'This Love', 'Rise',
            'No Good (Attack the Radical)', 'Live in a Hole', 'Regular People (Conceit)', 'By Demons Be Driven',
            'Hollow',
        ]),
    },
    {
        album: 'Chocolate Starfish and the Hot Dog Flavored Water', artist: 'Limp Bizkit', aspect: 1,
        cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/b2/70/c8/b270c885-3e28-3dfa-3bd3-faa6e5fa8540/15UMGIM36851.rgb.jpg/300x300bb.jpg',
        tracks: albumTracks('chocolate-starfish', [
            'Intro', 'Hot Dog', 'My Generation', 'Full Nelson', 'My Way', "Rollin' (Air Raid Vehicle)",
            "Livin' It Up", 'The One', 'Getcha Groove On - Dirt Road Mix', 'Take A Look Around', "It'll Be OK",
            'Boiler', 'Hold On', "Rollin' (Urban Assault Vehicle)", 'Outro',
        ]),
    },
    {
        album: '4', artist: 'Foreigner', aspect: 1,
        cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/1b/ba/5c/1bba5c8d-ba79-9b11-3406-0bbddc5bcb97/603497979752.jpg/300x300bb.jpg',
        tracks: albumTracks('foreigner-4', [
            'Night Life', 'Juke Box Hero', 'Break It Up', 'Waiting for a Girl like You', 'Luanne', 'Urgent',
            "I'm Gonna Win", 'Woman in Black', 'Girl on the Moon', "Don't Let Go",
            'Juke Box Hero - Nearly Unplugged', 'Waiting for a Girl Like You - Nearly Unplugged',
        ]),
    },
    {
        album: 'Descent', artist: 'Orbit Culture', aspect: 1,
        cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/ad/93/09/ad9309ce-2399-222b-c6e8-85185199e58e/197188675936.jpg/300x300bb.jpg',
        tracks: albumTracks('descent', [
            'Descending', 'Black Mountain', 'Sorrower', 'From The Inside', 'Vultures of North', 'Alienated',
            'The Aisle Of Fire', 'Undercity', 'Descent', 'Through Time',
        ]),
    },
    {
        album: 'Fallen', artist: 'Evanescence', aspect: 1,
        cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/10/4c/21/104c21e6-9ef0-4d3a-d1bd-d47167f121e5/00601501406300.rgb.jpg/300x300bb.jpg',
        tracks: albumTracks('fallen', [
            'Going Under', 'Bring Me to Life', "Everybody's Fool", 'My Immortal', 'Haunted', 'Tourniquet',
            'Imaginary', 'Taking Over Me', 'Hello', 'My Last Breath', 'Whisper',
        ]),
    },
    {
        album: 'Follow the Leader', artist: 'Korn', aspect: 1,
        cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/0c/43/c8/0c43c8b7-d3b5-b0a5-9c6d-799181983f21/886446148533.jpg/300x300bb.jpg',
        tracks: albumTracks('follow-the-leader', [
            "It's On!", 'Freak On a Leash', 'Got the Life', 'Dead Bodies Everywhere', 'Children of the Korn',
            'B.B.K.', 'Pretty', 'All In the Family', 'Reclaim My Place', 'Justin', 'Seed', 'Cameltosis',
            'My Gift to You',
        ]),
    },
    {
        album: 'Paranoid', artist: 'Black Sabbath', aspect: 1,
        cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/be/27/91/be279120-2285-16c6-c7ba-9d6643d4a948/075992732727.jpg/300x300bb.jpg',
        tracks: albumTracks('paranoid', [
            'War Pigs', 'Paranoid', 'Planet Caravan', 'Iron Man', 'Electric Funeral', 'Hand Of Doom',
            'Rat Salad - Instrumental', 'Fairies Wear Boots',
        ]),
    },
];
