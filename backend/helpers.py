import asyncio
import queue


async def shutdown_ws(ws_task, shutdown_task):
    try:
        done, _ = await asyncio.wait(
            [ws_task, shutdown_task],
            return_when=asyncio.FIRST_COMPLETED)
    
        if shutdown_task in done:
            return

        return ws_task.result()

    finally:
        for task in (ws_task, shutdown_task):
            if not task.done():
                task.cancel()

def queue_push(trade_queue, trade_data):
    try:
        trade_queue.put_nowait(trade_data)
    except queue.Full:
        print("Queue full. Dropping request")
    except Exception as error:
        print(error)