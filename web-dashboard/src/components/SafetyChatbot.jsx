import React, { useState, useRef, useEffect } from 'react';

const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY;

export default function SafetyChatbot({ touristData, safetyScore }) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef(null);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  // Welcome message when opened
  useEffect(() => {
    if (isOpen && messages.length === 0) {
      const name = touristData?.name ? touristData.name.split(' ')[0] : 'there';
      setMessages([{ 
        role: 'assistant', 
        content: `Hello ${name}! 👋 I am TourHelp AI. How can I help you stay safe today?` 
      }]);
    }
  }, [isOpen, touristData]);

  const handleSend = async () => {
    if (!input.trim() || isTyping) return;
    
    const userMsg = input.trim();
    setMessages(prev => [...prev, { role: 'user', content: userMsg }]);
    setInput('');
    setIsTyping(true);

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`;
      
      const promptContext = `
        You are TourHelp AI, a friendly safety assistant for tourists in India. Keep answers concise, helpful, and under 100 words.
        Tourist Name: ${touristData?.name || 'Unknown'}
        Current Safety Score: ${safetyScore}/100
        User Question: ${userMsg}
      `;

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptContext }] }]
        })
      });

      const data = await response.json();
      const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || "Sorry, I couldn't process that. Try again.";
      
      setMessages(prev => [...prev, { role: 'assistant', content: reply }]);
    } catch (err) {
      setMessages(prev => [...prev, { role: 'assistant', content: "Network error. Please try again." }]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <>
      {/* Floating Action Button */}
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="chatbot-fab"
      >
        {isOpen ? '✕' : '🤖'}
      </button>

      {/* Chat Window */}
      {isOpen && (
        <div className="chatbot-window">
          <div className="chatbot-header">
            <strong>TourHelp AI</strong>
            <span style={{ fontSize: '12px', opacity: 0.8 }}>Powered by Gemini</span>
          </div>
          
          <div className="chatbot-messages">
            {messages.map((msg, i) => (
               <div key={i} className={`chat-bubble ${msg.role}`}>
                {msg.content}
              </div>
            ))}
            {isTyping && <div className="chat-typing">TourHelp AI is thinking...</div>}
            <div ref={messagesEndRef} />
          </div>

          <div className="chatbot-input">
            <input 
              value={input} 
              onChange={e => setInput(e.target.value)}
              onKeyPress={e => e.key === 'Enter' && handleSend()}
              placeholder="Ask for safety advice..."
            />
            <button onClick={handleSend} disabled={isTyping}>➤</button>
          </div>
        </div>
      )}
    </>
  );
}
