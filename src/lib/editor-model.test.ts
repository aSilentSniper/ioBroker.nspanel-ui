import { expect } from 'chai';
import type { RoomConfig } from './floorplan';
import { parseRooms } from './floorplan';
import {
	addRect,
	addRoom,
	clampRect,
	deleteRect,
	findRectAt,
	freeRect,
	handlePositions,
	moveRect,
	patchRoom,
	rectFromDrag,
	reorderRoom,
	resizeRect,
	handleEdges,
	snapEdges,
	snapMove,
	serializeRooms,
	setRect,
	snap,
} from './editor-model';

const ROOMS: RoomConfig[] = [
	{ id: 'a', name: 'A', rects: [[0, 0, 100, 100]] },
	{
		id: 'b',
		name: 'B',
		rects: [
			[50, 50, 100, 100],
			[150, 50, 20, 20],
		],
		stateId: 'x.y',
	},
];

describe('editor-model', () => {
	it('snaps to the grid', () => {
		expect(snap(5)).to.equal(4);
		expect(snap(6)).to.equal(8);
		expect(snap(5, 1)).to.equal(5);
	});

	it('clamps into the drawing area', () => {
		expect(clampRect([-10, -10, 50, 50])).to.deep.equal([0, 0, 50, 50]);
		expect(clampRect([430, 230, 50, 50])).to.deep.equal([390, 190, 50, 50]);
		expect(clampRect([0, 0, 1000, 1000])).to.deep.equal([0, 0, 440, 240]);
	});

	it('builds a rectangle from a drag in any direction', () => {
		expect(rectFromDrag(10, 10, 50, 40)).to.deep.equal([12, 12, 40, 28]);
		expect(rectFromDrag(50, 40, 10, 10)).to.deep.equal([12, 12, 40, 28]);
		expect(rectFromDrag(-20, -20, 30, 30)).to.deep.equal([0, 0, 52, 52]);
	});

	it('moves with snapping and stays inside', () => {
		expect(moveRect([8, 8, 100, 50], 10, 3)).to.deep.equal([20, 12, 100, 50]);
		expect(moveRect([8, 8, 100, 50], -100, 1000)).to.deep.equal([0, 190, 100, 50]);
	});

	it('resizes by one handle and keeps the opposite side', () => {
		expect(resizeRect([20, 20, 100, 60], 'e', 20, 0)).to.deep.equal([20, 20, 120, 60]);
		expect(resizeRect([20, 20, 100, 60], 'nw', 8, 8)).to.deep.equal([28, 28, 92, 52]);
		expect(resizeRect([20, 20, 100, 60], 'w', 500, 0)).to.deep.equal([104, 20, 16, 60]);
		expect(resizeRect([20, 20, 100, 60], 's', 0, 1000)).to.deep.equal([20, 20, 100, 220]);
		expect(resizeRect([20, 20, 100, 60], 'n', 0, -1000)).to.deep.equal([20, 0, 100, 80]);
	});

	it('lists eight handles', () => {
		const handles = handlePositions([0, 0, 100, 50]);
		expect(handles).to.have.length(8);
		expect(handles.find(h => h.handle === 'se')).to.deep.equal({ handle: 'se', x: 100, y: 50 });
		expect(handles.find(h => h.handle === 'n')).to.deep.equal({ handle: 'n', x: 50, y: 0 });
	});

	it('finds the topmost rectangle', () => {
		expect(findRectAt(ROOMS, 10, 10)).to.deep.equal({ room: 0, rect: 0 });
		expect(findRectAt(ROOMS, 60, 60)).to.deep.equal({ room: 1, rect: 0 });
		expect(findRectAt(ROOMS, 160, 60)).to.deep.equal({ room: 1, rect: 1 });
		expect(findRectAt(ROOMS, 300, 200)).to.equal(null);
	});

	it('adds rooms and rectangles without touching the original', () => {
		const added = addRoom(ROOMS, [0, 0, 10, 10]);
		expect(added).to.have.length(3);
		expect(added[2].name).to.equal('RAUM 3');
		expect(ROOMS).to.have.length(2);
		expect(addRect(ROOMS, 0, [1, 2, 3, 4])[0].rects).to.have.length(2);
	});

	it('finds a free place for a new tile', () => {
		expect(freeRect([])).to.deep.equal([0, 0, 100, 64]);
		expect(freeRect(ROOMS)).to.deep.equal([172, 0, 100, 64]);
	});

	it('changes and deletes rectangles', () => {
		expect(setRect(ROOMS, { room: 1, rect: 1 }, [0, 0, 1, 1])[1].rects[1]).to.deep.equal([0, 0, 1, 1]);
		expect(deleteRect(ROOMS, { room: 1, rect: 1 })[1].rects).to.have.length(1);
		expect(deleteRect(ROOMS, { room: 0, rect: 0 })).to.have.length(1);
		expect(deleteRect(ROOMS, { room: 9, rect: 0 })).to.equal(ROOMS);
	});

	it('patches rooms and drops an empty datapoint', () => {
		expect(patchRoom(ROOMS, 0, { name: 'NEU' })[0].name).to.equal('NEU');
		expect(patchRoom(ROOMS, 1, { stateId: '' })[1]).to.not.have.property('stateId');
	});

	it('reorders rooms within bounds', () => {
		expect(reorderRoom(ROOMS, 0, 1).map(r => r.id)).to.deep.equal(['b', 'a']);
		expect(reorderRoom(ROOMS, 0, -1)).to.equal(ROOMS);
	});

	it('serializes to JSON the settings can read back', () => {
		const text = serializeRooms(ROOMS);
		expect(text.split('\n')).to.have.length(4);
		expect(parseRooms(text).rooms).to.deep.equal(ROOMS);
		expect(serializeRooms([])).to.equal('[]');
	});

	it('snaps edges of a new rectangle to the other parts of the room', () => {
		const others: [number, number, number, number][] = [[0, 0, 100, 100]];
		// dragged next to the room with a small gap
		expect(
			snapEdges([104, 48, 60, 52], others, { left: true, right: true, top: true, bottom: true }),
		).to.deep.equal([100, 48, 64, 52]);
		// aligned at the bottom
		expect(snapEdges([100, 50, 60, 46], others, { bottom: true })).to.deep.equal([100, 50, 60, 50]);
		// too far away, nothing happens
		expect(snapEdges([140, 50, 60, 40], others, { left: true })).to.deep.equal([140, 50, 60, 40]);
		// never smaller than the minimum
		expect(snapEdges([20, 20, 20, 20], [[0, 0, 30, 30]], { right: true })).to.deep.equal([20, 20, 20, 20]);
	});

	it('reports which edges a handle moves', () => {
		expect(handleEdges('nw')).to.deep.equal({ left: true, right: false, top: true, bottom: false });
		expect(handleEdges('s')).to.deep.equal({ left: false, right: false, top: false, bottom: true });
	});

	it('shifts a moved rectangle so its sides line up', () => {
		const others: [number, number, number, number][] = [[0, 0, 100, 100]];
		expect(snapMove([104, 52, 60, 30], others)).to.deep.equal([100, 52, 60, 30]);
		expect(snapMove([104, 96, 60, 40], others)).to.deep.equal([100, 100, 60, 40]);
		expect(snapMove([200, 200, 60, 40], others)).to.deep.equal([200, 200, 60, 40]);
	});
});
