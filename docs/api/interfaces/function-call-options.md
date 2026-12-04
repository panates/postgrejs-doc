---
sidebar_position: 12
---

# FunctionCallOptions

Options for [`Connection.callFunction()`](../classes/connection.md#callfunction).

| Key            | Type            | Default            | Description                                                                                      |
|----------------|-----------------|--------------------|----------------------------------------------------------------------------------------------------|
| `argFormats`   | `DataFormat[]`  |                    | Format of each argument, applied positionally: omit for text (the default) applied to every argument, a single entry to apply it to all of them, or one entry per argument. |
| `resultFormat` | `DataFormat`    | `DataFormat.text`  | Format the function's return value comes back in.                                                  |
| `signal`       | `AbortSignal`   |                    | Cancels the call. On 3.17.1 it is not declared on `FunctionCallOptions`: `callFunction()` accepts it through its parameter type, `FunctionCallOptions & { signal?: AbortSignal }`, so it works there but a variable typed as `FunctionCallOptions` cannot hold it. In the next release (after 3.17.1), `signal` is a member of `FunctionCallOptions`. See [Cancellation & Timeouts](../../reliability/cancellation.md). |

See the [Function Call Protocol](../../realtime/function-call.md) guide for usage.
