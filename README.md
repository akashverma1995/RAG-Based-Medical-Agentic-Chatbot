# RAG-Based-Medical-Agentic-Chatbot

## Create Enviorment
    python -m venv .venv
    
 Activate Enviorment

    .venv\Scripts\activate

  Install Dependencies
   
    pip install -r requirements.txt
    
### Run the Application

    python src/app.py

   
### API ENDPOINTS

| Endpoint | Description |
| --- | --- |
| GET /api/chat | Get list of all chat sessions |
| GET /api/chat/:chatId/messages | Get messages for a chat session |
| POST /api/chat | Create a new chat session |
| POST /api/chat/:chatId/messages | Send a message |
| POST /api/chat/:chatId/feedback | Send feedback |
| POST /api/chat/:chatId/feedback/approve | Approve feedback |
| POST /api/chat/:chatId/feedback/reject | Reject feedback |

###