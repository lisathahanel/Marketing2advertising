import * as nodeStreams from 'node:stream';

export default nodeStreams;
export const Stream = nodeStreams.Stream;
export const Readable = nodeStreams.Readable;
export const Writable = nodeStreams.Writable;
export const Duplex = nodeStreams.Duplex;
export const Transform = nodeStreams.Transform;
export const PassThrough = nodeStreams.PassThrough;
export const pipeline = nodeStreams.pipeline;
export const finished = nodeStreams.finished;
export const addAbortSignal = nodeStreams.addAbortSignal;
export const compose = nodeStreams.compose;
export const promises = nodeStreams.promises;
