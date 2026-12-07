import { useEffect, useState, useRef } from 'react';
import { FaUserCircle } from 'react-icons/fa';
import { IoMdSend } from 'react-icons/io';
import botIcon from '../assets/head-sm.svg';
import botEyes from '../assets/head-eyes.svg';
import './max.css';

// Backend base URL. Set REACT_APP_MAX_API_URL at build time for production
// (e.g. https://max.example.com/api); defaults to the local Rasa server.
const MAX_API_URL = (process.env.REACT_APP_MAX_API_URL || 'http://localhost:5005').replace(/\/$/, '');
const REQUEST_TIMEOUT_MS = 15000;
const MAX_INPUT_LENGTH = 300;

// Shown when the backend answers but has no response for the message
// (NLU fallback with no fallback rule in the trained model).
const NO_ANSWER_MSG = "Query not recognized. My programming covers Matt's work, skills, projects, education and contact details. Please rephrase your inquiry.";

const LINKEDIN_URL = 'https://www.linkedin.com/in/matthewgarypage/';

// Bot replies are plain text; turn any https:// address in them into a link.
// React escapes the text, so this never injects HTML.
function linkify(text) {
    if (!text) return text;
    return text.split(/(https:\/\/[^\s]+)/g).map((part, i) =>
        i % 2 === 1
            ? <a key={i} href={part} target="_blank" rel="noopener noreferrer">{part}</a>
            : part
    );
}

// One conversation per browser tab, so visitors never share a Rasa tracker.
function getSenderId() {
    const key = 'maxSenderId';
    try {
        let id = window.sessionStorage.getItem(key);
        if (!id) {
            id = 'web-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
            window.sessionStorage.setItem(key, id);
        }
        return id;
    } catch (e) {
        return 'web-' + Math.random().toString(36).slice(2);
    }
}

function Basic(){
    const [chat,setChat] = useState([]);
    const [inputMessage,setInputMessage] = useState('');
    const [botTyping,setbotTyping] = useState(false);
    const blinkingRef = useRef(null);
    const greetingTypeRef = useRef(null);
    const nameGreetingRef = useRef(null);

    const [headerClass, setHeaderClass] = useState('cardHeader'); // State for managing header class
    const messageAreaRef = useRef(null); // Ref for the message area

    useEffect(() => {
        // Initial blinking on page load
        if (blinkingRef.current) {
            blinkingRef.current.classList.add('initial-blink');
        }
        if (greetingTypeRef.current) {
            greetingTypeRef.current.classList.add('greeting-type');
        }
        if (nameGreetingRef.current) {
            nameGreetingRef.current.classList.add('name-greeting');
        }

        const timer = setTimeout(() => {
            if (blinkingRef.current) {
                blinkingRef.current.classList.remove('initial-blink');
            }
            if (greetingTypeRef.current) {
                greetingTypeRef.current.classList.remove('greeting-type');
            }
            if (nameGreetingRef.current) {
                nameGreetingRef.current.classList.remove('name-greeting');
            }
        }, 1500);

        return () => clearTimeout(timer); // Cleanup the timer on component unmount
    }, []);

    useEffect(() => {
        // Blinking when the bot starts typing
        if (botTyping) {
            blinkingRef.current.classList.add('blinking');
        } else {
            blinkingRef.current.classList.remove('blinking');
            // blinkingRef.current.style.display = "none";
        }
    }, [botTyping]);

    useEffect(()=>{
            const objDiv = document.getElementById('messageArea');
            objDiv.scrollTop = objDiv.scrollHeight;
        },[chat])

    useEffect(() => {
        // Add scroll event listener to detect scrolling in message area
        const handleScroll = () => {
            if (messageAreaRef.current.scrollTop > 0) {
                setHeaderClass('cardHeader scrolled');
            } else {
                setHeaderClass('cardHeader');
            }
        };

        const messageArea = messageAreaRef.current;
        messageArea.addEventListener('scroll', handleScroll);

        return () => {
            messageArea.removeEventListener('scroll', handleScroll);
        };
    }, []);

    const handleSubmit=(evt)=>{
        evt.preventDefault();
        const name = getSenderId();
        const message = inputMessage.trim();
        const request_temp = {sender : "user", sender_id : name , msg : message};

        if(message !== ""){
            if (botTyping) return; // one request in flight at a time
            setChat(chat => [...chat, request_temp]);
            setbotTyping(true);
            setInputMessage('');
            rasaAPI(name,message);
        }
        else{
            window.alert("Please enter valid message");
        }
        
    }

    const rasaAPI = async function handleClick(name, msg) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
        try {
            const response = await fetch(`${MAX_API_URL}/webhooks/rest/webhook`, {
                method: 'POST',
                headers: {
                    'Accept': 'application/json',
                    'Content-Type': 'application/json',
                },
                credentials: "omit",
                signal: controller.signal,
                body: JSON.stringify({ "sender": name, "message": msg }),
            });

            if (!response.ok) {
                throw new Error('Network response was not ok');
            }

            const data = await response.json();

            // Rasa can return several messages per turn (text and/or image).
            const botMessages = (Array.isArray(data) ? data : [])
                .filter(m => m && (m.text || m.image))
                .map(m => ({ sender: "bot", recipient_id: m.recipient_id, msg: m.text, image: m.image }));
            if (botMessages.length === 0) {
                botMessages.push({ sender: "bot", msg: NO_ANSWER_MSG });
            }
            setbotTyping(false);
            setChat(chat => [...chat, ...botMessages]);
        } catch (error) {
            console.error('MAX backend unavailable:', error.name);
            const errorMsg = { sender: "bot", msg: `Sorry, human, I'm down or having technical difficulties. You can reach Matt on LinkedIn: ${LINKEDIN_URL}` };
            setbotTyping(false);
            setChat(chat => [...chat, errorMsg]);
        } finally {
            clearTimeout(timeout);
        }
    }

    const stylecard = {
        maxWidth : '100%',
        paddingLeft: '0px',
        paddingRight: '0px',
        borderRadius: '30px',
        border: '0px',

    }
    const styleHeader = {
        borderRadius: '0px 0px 0px 0px',
        backgroundColor: '#1d1b22',
        color: '#fff',
    }
    const styleFooter = {
        borderRadius: '0px 0px 0px 0px',
        backgroundColor: '#1d1b22',
        padding: '15px',
        width: '100%',
    }
    const styleBody = {
        padding : '15px',
        height: '28rem',
        overflowY: 'a',
        overflowX: 'hidden',
        
    }

    return (
      <div>
        {/* <button onClick={()=>rasaAPI("Matt","hi")}>Try this</button> */}
        
        <div className="container-fluid">
        <div className="row justify-content-center">
            
                <div className="card" style={stylecard}>
                    <div className={headerClass} style={styleHeader}>
                        <img className="bot-eyes initial-blink blinking" ref={blinkingRef} style={{marginRight: '15px'}} src={botEyes} height="128px" width="128px" alt="botEyes" />
                        <img className="bot" style={{marginRight: '15px'}} src={botIcon} height="128px" width="128px" alt="bot" />
                        <div className="bot-desc">
                            <h1 className="greeting" ref={greetingTypeRef} style={{marginBottom:'0px'}}>Greetings Human</h1>
                            <h2 ref={nameGreetingRef}>I am <span>MAX</span></h2>
                            {/* {botTyping ? <h6>Bot Typing....</h6> : null} */}
                        </div> 
                        <div className="bot-desc-scrolled">
                            <h2>I am <span>MAX</span></h2>
                        </div>     
                    </div>
                    <div className="cardBody" id="messageArea" ref={messageAreaRef} style={styleBody}>
                        <div className="row msgarea">
                            {chat.map((user,key) => (
                                <div key={key}>
                                    {user.sender==='bot' ?
                                        (
                                            
                                            <div className= 'msgalignstart'>
                                                <img className="botIcon" style={{padding: '5px'}} src={botIcon} height="58px" width="58px" alt="botIcon" />
                                                <h5 className="botmsg">
                                                    {linkify(user.msg)}
                                                    {user.image ? <img src={user.image} alt="" style={{display: 'block', maxWidth: '100%', marginTop: user.msg ? '10px' : 0, borderRadius: '10px'}} /> : null}
                                                </h5>
                                            </div>
                                        
                                        )

                                        :(
                                            <div className= 'msgalignend'>
                                                <h5 className="usermsg">{user.msg}</h5>
                                                <FaUserCircle className="userIcon" style={{padding: '5px'}} />
                                            </div>
                                        )
                                    }
                                </div>
                            ))} 
                        </div>
                
                    </div>
                    <div className="cardFooter text-white" style={styleFooter}>
                        <div className="row">
                            <form className="form" style={{display: 'flex', justifyContent: 'space-evenly'}} onSubmit={handleSubmit}>
                                <div className="w-100" style={{marginRight:'15px'}}>
                                    <input onChange={e => setInputMessage(e.target.value)} value={inputMessage} type="text" className="msginp" maxLength={MAX_INPUT_LENGTH} aria-label="Message MAX"></input>
                                </div>
                                <div className="cola">
                                    <button type="submit" className="circleBtn" ><IoMdSend className="sendBtn" /></button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            </div>
        </div>
      </div>
    );
}

export default Basic;