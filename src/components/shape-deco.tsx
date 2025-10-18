export function ShapeDeco() {
    return (
        <div 
            className="absolute -z-0"
            style={{ top: '2vh', left: '-5vw' }}
            aria-hidden="true"
        >
            <div 
                style={{
                    width: '215px',
                    height: '252px',
                    borderRadius: '50%',
                    background: '#FF87CF',
                    filter: 'blur(100px)',
                }}
            />
        </div>
    );
}
